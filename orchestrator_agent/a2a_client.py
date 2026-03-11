"""A2A JSON-RPC client for calling sub-agents via message/send and tasks/get."""

from __future__ import annotations

import json
import logging
import time
import uuid
from typing import Any

import httpx

from orchestrator_agent.config import (
    A2A_API_KEY,
    A2A_CERT_PATH,
    A2A_CLIENT_ID,
    A2A_KEY_PATH,
    A2A_MAX_POLLS,
    A2A_POLL_INTERVAL,
    A2A_REQUEST_TIMEOUT,
    A2A_USER_AGENT,
)

logger = logging.getLogger(__name__)


def _extract_text_from_parts(parts: list[dict[str, Any]]) -> str:
    """Extract text from message parts (kind=text)."""
    texts = []
    for p in parts or []:
        if isinstance(p, dict) and p.get("kind") == "text":
            t = p.get("text")
            if isinstance(t, str) and t.strip():
                texts.append(t.strip())
    return "\n".join(texts) if texts else ""


def _extract_response_text(result: dict[str, Any]) -> str:
    """Extract agent response text from A2A result (task or message)."""
    kind = result.get("kind")
    parts: list[dict] = []

    if kind == "message":
        parts = result.get("parts") or []
    elif kind == "task":
        status = result.get("status") or {}
        msg = status.get("message")
        if msg:
            parts = msg.get("parts") or []
        if not parts:
            artifacts = result.get("artifacts") or []
            for art in artifacts:
                p = art.get("parts") or []
                parts.extend(p)

    return _extract_text_from_parts(parts)


class A2AClient:
    """A2A JSON-RPC client with mTLS support for sub-agent calls."""

    def __init__(
        self,
        *,
        cert_path: str | None = None,
        key_path: str | None = None,
        client_id: str | None = None,
        user_agent: str | None = None,
        api_key: str | None = None,
        timeout: float | None = None,
        poll_interval: float | None = None,
        max_polls: int | None = None,
    ) -> None:
        self.cert_path = cert_path or A2A_CERT_PATH
        self.key_path = key_path or A2A_KEY_PATH
        self.client_id = client_id or A2A_CLIENT_ID
        self.user_agent = user_agent or A2A_USER_AGENT
        self.api_key = api_key or A2A_API_KEY
        self.timeout = timeout if timeout is not None else A2A_REQUEST_TIMEOUT
        self.poll_interval = poll_interval if poll_interval is not None else A2A_POLL_INTERVAL
        self.max_polls = max_polls if max_polls is not None else A2A_MAX_POLLS

    def _get_cert_tuple(self) -> tuple[str, str] | None:
        """Return (cert_path, key_path) for mTLS, or None if not configured."""
        if self.cert_path and self.key_path:
            return (self.cert_path, self.key_path)
        return None

    def _build_headers(self, extra_headers: dict[str, str] | None = None) -> dict[str, str]:
        headers: dict[str, str] = {
            "Content-Type": "application/json",
            "X-Client-ID": self.client_id,
            "User-Agent": self.user_agent,
        }
        if self.api_key:
            headers["API-Key"] = self.api_key
            headers["X-Api-Key"] = self.api_key
        if extra_headers:
            headers.update(extra_headers)
        return headers

    def _jsonrpc_request(
        self,
        url: str,
        method: str,
        params: dict[str, Any],
        *,
        request_id: str | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """Send a JSON-RPC 2.0 request and return the result or raise on error."""
        req_id = request_id or str(uuid.uuid4())
        body = {
            "jsonrpc": "2.0",
            "id": req_id,
            "method": method,
            "params": params,
        }

        cert = self._get_cert_tuple()
        if not cert:
            raise RuntimeError(
                "mTLS certificate required for sub-agent calls. "
                "Set A2A_CERT_PATH and A2A_KEY_PATH environment variables."
            )

        with httpx.Client(
            cert=cert,
            timeout=self.timeout,
            verify=True,
        ) as client:
            resp = client.post(
                url,
                json=body,
                headers=self._build_headers(extra_headers),
            )
            resp.raise_for_status()
            data = resp.json()

        if "error" in data:
            err = data["error"]
            code = err.get("code", -1)
            msg = err.get("message", str(err))
            raise RuntimeError(f"A2A error ({code}): {msg}")

        return data.get("result", {})

    def send_message(
        self,
        url: str,
        text: str,
        *,
        message_id: str | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """
        Send message/send and return full result.
        Handles task polling if status is submitted/working.
        """
        msg_id = message_id or f"msg-{uuid.uuid4()}"
        params = {
            "message": {
                "role": "user",
                "messageId": msg_id,
                "parts": [{"kind": "text", "text": text}],
            }
        }

        result = self._jsonrpc_request(
            url,
            "message/send",
            params,
            request_id=f"req-{uuid.uuid4()}",
            extra_headers=extra_headers,
        )

        kind = result.get("kind")
        if kind == "message":
            return result

        if kind == "task":
            state = (result.get("status") or {}).get("state", "")
            task_id = result.get("id")
            if state in ("submitted", "working") and task_id:
                result = self._poll_task(url, task_id, extra_headers=extra_headers)
            return result

        return result

    def _poll_task(
        self,
        base_url: str,
        task_id: str,
        *,
        extra_headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        """Poll tasks/get until task reaches terminal state."""
        for _ in range(self.max_polls):
            result = self._jsonrpc_request(
                base_url,
                "tasks/get",
                {"id": task_id},
                request_id=f"poll-{uuid.uuid4()}",
                extra_headers=extra_headers,
            )
            state = (result.get("status") or {}).get("state", "")
            if state in ("completed", "input-required", "failed", "cancelled"):
                return result
            time.sleep(self.poll_interval)
        raise TimeoutError(f"Task {task_id} did not complete within {self.max_polls} polls")

    def call_agent(
        self,
        url: str,
        message: str,
        *,
        agent_name: str | None = None,
        extra_headers: dict[str, str] | None = None,
    ) -> tuple[str, list[dict[str, Any]]]:
        """
        Call a sub-agent and return (response_text, raw_parts_for_debug).
        """
        logger.info("Calling sub-agent %s at %s", agent_name or url, url)
        result = self.send_message(url, message, extra_headers=extra_headers)
        text = _extract_response_text(result)
        parts = []
        if result.get("kind") == "task":
            status = result.get("status") or {}
            msg = status.get("message")
            if msg and msg.get("parts"):
                parts = msg.get("parts", [])
        elif result.get("kind") == "message":
            parts = result.get("parts") or []
        return text, parts
