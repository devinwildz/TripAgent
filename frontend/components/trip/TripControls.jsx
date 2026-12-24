
"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  CalendarDays,
  ChevronDown,
  Users,
  Plus,
} from "lucide-react";

export default function TripControls() {
  const [date, setDate] = useState("");
  const [people, setPeople] = useState("2");

  function handleAddTrip() {
    toast.info("Trip controls are not available yet.");
  }

  return (
    <div className="space-y-2">
      <label className="flex items-center gap-2 rounded-xl border border-[#e8e8ee] px-3 py-2.5">
        <CalendarDays size={16} className="text-gray-400" />
        <input
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
          className="w-full bg-transparent text-xs text-[#50515a] outline-none"
          aria-label="Travel date"
        />
      </label>

      <label className="flex items-center gap-2 rounded-xl border border-[#e8e8ee] px-3 py-2.5">
        <Users size={16} className="text-gray-400" />
        <select
          value={people}
          onChange={(event) => setPeople(event.target.value)}
          className="w-full bg-transparent text-xs text-[#50515a] outline-none"
          aria-label="Number of travelers"
        >
          <option value="1">1 Person</option>
          <option value="2">2 People</option>
          <option value="3">3 People</option>
          <option value="4">4 People</option>
          <option value="5">5 People</option>
          <option value="6">6 People</option>
          <option value="7">7+ People</option>
        </select>
        <ChevronDown size={14} className="text-gray-400" />
      </label>

      <button
        onClick={handleAddTrip}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#9855e8] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#8544d4]"
      >
        <Plus size={15} />
        Add to Trip
      </button>
    </div>
  );
}
