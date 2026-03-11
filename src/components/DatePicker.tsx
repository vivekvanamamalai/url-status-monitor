import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, startOfWeek, endOfWeek, setYear, setMonth, getYear, getMonth, isBefore, endOfDay } from 'date-fns';

interface DatePickerProps {
  selectedDate: Date | null;
  onDateSelect: (date: Date) => void;
  maxDate: Date;
}

const DatePicker = ({ selectedDate, onDateSelect, maxDate }: DatePickerProps) => {
  const [isOpen, setIsOpen] = useState(false);
  // Initialize with selectedDate or today, but ensure it doesn't exceed maxDate
  const getInitialMonth = () => {
    const initial = selectedDate || new Date();
    return initial > maxDate ? maxDate : initial;
  };
  const [currentMonth, setCurrentMonth] = useState(getInitialMonth());
  const [viewMode, setViewMode] = useState<'calendar' | 'month' | 'year'>('calendar');
  const calendarRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // Sync currentMonth with selectedDate when it changes (only when date is actually selected)
  useEffect(() => {
    if (selectedDate) {
      // Ensure selectedDate doesn't exceed maxDate
      const dateToUse = selectedDate > maxDate ? maxDate : selectedDate;
      setCurrentMonth(dateToUse);
    }
  }, [selectedDate, maxDate]);

  // Reset to selectedDate or today when closing calendar (prevents flicker on reopen)
  useEffect(() => {
    if (!isOpen) {
      // Reset when closing - this way when it opens again, it's already at the right month
      let resetDate: Date;
      if (selectedDate) {
        resetDate = selectedDate;
      } else {
        resetDate = new Date();
      }
      // Ensure reset date doesn't exceed maxDate
      setCurrentMonth(resetDate > maxDate ? maxDate : resetDate);
      setViewMode('calendar');
    }
  }, [isOpen, selectedDate, maxDate]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (
        dropdownRef.current && 
        !dropdownRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setIsOpen(false);
        setViewMode('calendar');
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      
      // Update CSS custom properties for pure CSS positioning
      const updatePosition = () => {
        if (buttonRef.current && dropdownRef.current) {
          const rect = buttonRef.current.getBoundingClientRect();
          dropdownRef.current.style.setProperty('--btn-top', `${rect.bottom}px`);
          dropdownRef.current.style.setProperty('--btn-left', `${rect.left}px`);
          dropdownRef.current.style.setProperty('--btn-right', `${rect.right}px`);
          dropdownRef.current.style.setProperty('--btn-width', `${rect.width}px`);
        }
      };
      
      // Initial position - use setTimeout to ensure DOM is ready
      const timeoutId = setTimeout(() => {
        requestAnimationFrame(updatePosition);
      }, 0);
      
      // Update on scroll/resize
      window.addEventListener('scroll', updatePosition, true);
      window.addEventListener('resize', updatePosition);
      
      return () => {
        clearTimeout(timeoutId);
        window.removeEventListener('scroll', updatePosition, true);
        window.removeEventListener('resize', updatePosition);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const calendarStart = startOfWeek(monthStart);
  const calendarEnd = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });
  const weekDays = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  
  const currentYear = getYear(currentMonth);
  const maxYear = getYear(maxDate);
  const minYear = 2010; // Start from 2010 for more years
  const years = Array.from({ length: maxYear - minYear + 1 }, (_, i) => minYear + i).reverse();

  const handlePrevMonth = () => {
    if (viewMode === 'calendar') {
      setCurrentMonth(subMonths(currentMonth, 1));
    }
  };

  const handleNextMonth = () => {
    if (viewMode === 'calendar') {
      const nextMonth = addMonths(currentMonth, 1);
      const nextMonthStart = startOfMonth(nextMonth);
      const maxDateStart = startOfMonth(maxDate);
      
      // Allow navigation if next month is before or equal to maxDate month
      // Compare by year and month only
      const nextYear = getYear(nextMonthStart);
      const nextMonthNum = getMonth(nextMonthStart);
      const maxYear = getYear(maxDateStart);
      const maxMonthNum = getMonth(maxDateStart);
      
      if (nextYear < maxYear || (nextYear === maxYear && nextMonthNum <= maxMonthNum)) {
        setCurrentMonth(nextMonth);
      }
    }
  };

  // Check if next month navigation is allowed
  const canNavigateNext = () => {
    if (viewMode !== 'calendar') return false;
    const nextMonth = addMonths(currentMonth, 1);
    const nextMonthStart = startOfMonth(nextMonth);
    const maxDateStart = startOfMonth(maxDate);
    
    // Compare by year and month only
    const nextYear = getYear(nextMonthStart);
    const nextMonthNum = getMonth(nextMonthStart);
    const maxYear = getYear(maxDateStart);
    const maxMonthNum = getMonth(maxDateStart);
    
    return nextYear < maxYear || (nextYear === maxYear && nextMonthNum <= maxMonthNum);
  };

  const handleDateClick = (day: Date) => {
    // Check if day is valid (not disabled)
    if (!isDateDisabled(day)) {
      onDateSelect(day);
      setIsOpen(false);
      setViewMode('calendar');
    }
  };

  const handleYearSelect = (year: number) => {
    // Create a new date with the selected year, keeping the current month and day
    let newDate = setYear(currentMonth, year);
    
    // Ensure the resulting date doesn't exceed maxDate
    const newMonthStart = startOfMonth(newDate);
    const maxDateStart = startOfMonth(maxDate);
    
    // If the new date would exceed maxDate, use maxDate instead
    if (newDate > maxDate) {
      newDate = maxDate;
    }
    
    // If the month would be invalid for this year, adjust to a valid month
    if (newMonthStart > maxDateStart) {
      newDate = maxDate;
    }
    
    setCurrentMonth(newDate);
    setViewMode('calendar');
  };

  const handleMonthSelect = (month: number) => {
    // Create a new date with the selected month, keeping the current year
    let newDate = setMonth(currentMonth, month);
    
    // Ensure the resulting date doesn't exceed maxDate
    const newMonthStart = startOfMonth(newDate);
    const maxDateStart = startOfMonth(maxDate);
    
    // If the new date would exceed maxDate, use maxDate instead
    if (newDate > maxDate) {
      newDate = maxDate;
    }
    
    // If the month would be invalid for this year, adjust to a valid month
    if (newMonthStart > maxDateStart) {
      newDate = maxDate;
    }
    
    setCurrentMonth(newDate);
    setViewMode('calendar');
  };

  const isDateDisabled = (day: Date) => {
    const dayEnd = endOfDay(day);
    const maxDateEnd = endOfDay(maxDate);
    return isBefore(maxDateEnd, dayEnd);
  };
  
  const isDateSelected = (day: Date) => selectedDate && isSameDay(day, selectedDate);
  const isToday = (day: Date) => isSameDay(day, new Date());

  return (
    <div className="relative" ref={calendarRef}>
      {/* Date Input Button - More compact */}
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full h-[38px] px-3 py-2 border border-border rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-600 outline-none transition-all text-left text-slate-900 text-sm font-medium hover:border-primary-400 hover:bg-slate-50 bg-white shadow-sm flex items-center justify-between"
      >
        <div className="flex items-center gap-2.5">
          <svg className="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          <span className={selectedDate ? 'text-slate-900' : 'text-slate-400'}>
            {selectedDate ? format(selectedDate, 'MMM d, yyyy') : 'Select a date'}
          </span>
        </div>
        <svg className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Calendar Dropdown - Portal to body for pure CSS positioning */}
      {isOpen && createPortal(
        <div 
          ref={dropdownRef}
          className="calendar-dropdown"
        >
          {/* Header with Month/Year Navigation - Improved styling */}
          <div className="flex items-center justify-between mb-3 pb-3 border-b border-border sticky top-0 bg-white z-10">
            <button
              onClick={handlePrevMonth}
              disabled={viewMode !== 'calendar'}
              className="p-1.5 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="Previous month"
            >
              <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setViewMode(viewMode === 'month' ? 'calendar' : 'month')}
                className="px-2.5 py-1 text-sm font-semibold text-slate-900 hover:bg-primary-50 hover:text-primary-700 rounded-md transition-colors"
              >
                {format(currentMonth, 'MMM')}
              </button>
              <button
                onClick={() => setViewMode(viewMode === 'year' ? 'calendar' : 'year')}
                className="px-2.5 py-1 text-sm font-semibold text-slate-900 hover:bg-primary-50 hover:text-primary-700 rounded-md transition-colors"
              >
                {format(currentMonth, 'yyyy')}
              </button>
            </div>

            <button
              onClick={handleNextMonth}
              disabled={viewMode !== 'calendar' || !canNavigateNext()}
              className="p-1.5 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              aria-label="Next month"
            >
              <svg className="w-4 h-4 text-slate-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </div>

          {/* Year Picker View - Scrollable with better UX */}
          {viewMode === 'year' && (
            <div>
              <div className="text-xs font-semibold text-slate-600 mb-3 text-center">Select Year</div>
              <div className="grid grid-cols-4 gap-1.5 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar pb-2">
                {years.map((year) => (
                  <button
                    key={year}
                    onClick={() => handleYearSelect(year)}
                    className={`px-2.5 py-2 text-xs font-medium rounded-md transition-all ${
                      year === currentYear
                        ? 'bg-primary-600 text-white shadow-sm'
                        : 'bg-slate-50 text-slate-700 hover:bg-primary-50 hover:text-primary-700 hover:border-primary-200 border border-transparent'
                    }`}
                  >
                    {year}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Month Picker View - Improved styling */}
          {viewMode === 'month' && (
            <div>
              <div className="text-xs font-semibold text-slate-600 mb-3 text-center">Select Month</div>
              <div className="grid grid-cols-3 gap-1.5">
                {months.map((month, index) => {
                  // Check if this month would be valid for the current year
                  const testDate = setMonth(setYear(new Date(), getYear(currentMonth)), index);
                  const testMonthStart = startOfMonth(testDate);
                  const maxDateStart = startOfMonth(maxDate);
                  
                  // Disable if month start is after maxDate start
                  const isDisabled = testMonthStart > maxDateStart;
                  const isSelected = getMonth(currentMonth) === index;
                  
                  return (
                    <button
                      key={month}
                      onClick={() => handleMonthSelect(index)}
                      disabled={isDisabled}
                      className={`px-2.5 py-2 text-xs font-medium rounded-md transition-all ${
                        isSelected
                          ? 'bg-primary-600 text-white shadow-sm'
                          : isDisabled
                          ? 'bg-slate-50 text-slate-300 cursor-not-allowed opacity-50'
                          : 'bg-slate-50 text-slate-700 hover:bg-primary-50 hover:text-primary-700 hover:border-primary-200 border border-transparent'
                      }`}
                    >
                      {month.substring(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Calendar View - Improved spacing and styling */}
          {viewMode === 'calendar' && (
            <div>
              {/* Week Day Headers */}
              <div className="grid grid-cols-7 gap-0.5 mb-1.5">
                {weekDays.map((day, index) => (
                  <div key={index} className="text-center text-[10px] font-semibold text-slate-500 py-1.5">
                    {day}
                  </div>
                ))}
              </div>

              {/* Calendar Grid */}
              <div className="grid grid-cols-7 gap-0.5">
                {days.map((day, idx) => {
                  const isCurrentMonth = isSameMonth(day, currentMonth);
                  const isSelected = isDateSelected(day);
                  const isDisabled = isDateDisabled(day);
                  const isTodayDate = isToday(day);

                  return (
                    <button
                      key={idx}
                      onClick={() => handleDateClick(day)}
                      disabled={isDisabled}
                      className={`
                        aspect-square rounded-md text-xs font-medium transition-all
                        ${!isCurrentMonth ? 'text-slate-300' : 'text-slate-700'}
                        ${isSelected 
                          ? 'bg-primary-600 text-white shadow-sm font-semibold scale-105' 
                          : isTodayDate && !isSelected
                          ? 'bg-primary-50 text-primary-600 border border-primary-300 font-semibold'
                          : isCurrentMonth && !isDisabled
                          ? 'hover:bg-slate-100 hover:border-slate-300 border border-transparent'
                          : ''
                        }
                        ${isDisabled ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}
                      `}
                    >
                      {format(day, 'd')}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>,
        document.body
      )}
    </div>
  );
};

export default DatePicker;
