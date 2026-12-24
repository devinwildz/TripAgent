
"use client";

import { useState } from "react";
import {
  Star,
  MapPin,
  Clock,
  Globe,
  Phone,
  ChevronRight,
  ExternalLink,
} from "lucide-react";

const tabs = ["Overview", "Activities", "Tours", "Location"];

export default function AttractionDetails() {
  const [activeTab, setActiveTab] = useState("Overview");

  return (
    <div>
      {/* Attraction heading */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[#292a31]">
            Solang Valley
          </h2>

          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-gray-400">
            <span className="flex items-center gap-1">
              <MapPin size={11} />
              Attraction
            </span>
            <span>•</span>
            <span>Near Manali, Himachal Pradesh</span>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#fff8e8] px-2 py-1">
          <Star size={12} className="fill-[#efa92e] text-[#efa92e]" />
          <span className="text-xs font-semibold text-[#a97716]">
            4.8
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex items-center justify-between border-b border-[#ededf1]">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`relative px-1 pb-3 text-[11px] transition ${
              activeTab === tab
                ? "font-semibold text-[#9855e8]"
                : "text-gray-400 hover:text-gray-700"
            }`}
          >
            {tab}

            {activeTab === tab && (
              <span className="absolute bottom-0 left-0 h-0.5 w-full rounded-full bg-[#9855e8]" />
            )}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="min-h-[110px] py-4">
        {activeTab === "Overview" && (
          <div>
            <p className="text-xs leading-6 text-[#737784]">
              Solang Valley is a beautiful mountain destination
              near Manali, known for its scenic Himalayan views,
              snow-covered landscapes and outdoor adventures.
            </p>

            <button className="mt-3 flex items-center gap-1 text-xs font-semibold text-[#9250df]">
              Read More
              <ChevronRight size={14} />
            </button>
          </div>
        )}

        {activeTab === "Activities" && (
          <ul className="space-y-2 text-xs text-[#737784]">
            <li>• Enjoy mountain views and photography.</li>
            <li>• Explore seasonal outdoor activities.</li>
            <li>• Visit nearby scenic viewpoints.</li>
          </ul>
        )}

        {activeTab === "Tours" && (
          <p className="text-xs leading-6 text-[#737784]">
            Tour suggestions will appear here when we connect
            real destination search results.
          </p>
        )}

        {activeTab === "Location" && (
          <p className="text-xs leading-6 text-[#737784]">
            Solang Valley, near Manali, Himachal Pradesh, India.
          </p>
        )}
      </div>

      {/* Address details */}
      <div className="border-t border-[#ededf1] pt-4">
        <h3 className="mb-4 text-sm font-semibold text-[#30313a]">
          Address Details
        </h3>

        <div className="space-y-4">
          <div className="flex items-start gap-2">
            <MapPin size={15} className="mt-0.5 text-gray-400" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-[#484b55]">
                Address
              </p>
              <p className="mt-1 text-[11px] leading-5 text-gray-400">
                Solang Valley, Manali, Himachal Pradesh, India
              </p>
            </div>
          </div>

          <div className="flex items-start gap-2">
            <Clock size={15} className="mt-0.5 text-gray-400" />
            <div>
              <p className="text-xs font-medium text-[#484b55]">
                Opening information
              </p>
              <p className="mt-1 text-[11px] text-gray-400">
                Check local conditions before visiting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Globe size={15} className="text-gray-400" />
            <span className="text-xs text-gray-500">
              Official website not verified
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
