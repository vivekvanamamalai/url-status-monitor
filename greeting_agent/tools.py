"""Tools for the Greeting Agent: greet user and get current time."""

from __future__ import annotations

from datetime import datetime, timezone

from langchain_core.tools import tool


@tool
def greet_user(name: str = "") -> str:
    """Greet the user with a friendly hello. Use this when the user says hello, hi, hey, or greets you.
    If the user provides a name, use it in the greeting. Otherwise use a general greeting."""
    if name and name.strip():
        return f"Hello, {name.strip()}! Nice to meet you. How can I help you today?"
    return "Hello! Nice to meet you. How can I help you today? I can greet you or tell you the current time."


@tool
def get_current_time() -> str:
    """Get the current date and time. Use this when the user asks what time it is, what's the time, current time, date, or similar questions about time."""
    now = datetime.now(timezone.utc)
    local = datetime.now()
    return (
        f"The current time is {local.strftime('%I:%M %p')} ({local.strftime('%H:%M')} in 24-hour format). "
        f"Date: {local.strftime('%A, %B %d, %Y')}. "
        f"UTC: {now.strftime('%Y-%m-%dT%H:%M:%S')}Z."
    )


ALL_TOOLS = [greet_user, get_current_time]
