"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

export default function DestinationPanel({ tripData = null }) {
  const [destinationPhotoState, setDestinationPhotoState] = useState(null);
  const response = tripData;
  const tripPlan = response?.trip_plan;
  const tripContext = response?.trip_context;
  const destination =
    tripPlan?.destination ||
    tripContext?.destination ||
    "Your Destination";
  const destinationPhoto =
    destinationPhotoState?.destination === destination
      ? destinationPhotoState.photo
      : null;

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    if (!API_URL || destination === "Your Destination") {
      return () => {
        active = false;
        controller.abort();
      };
    }

    const loadDestinationPhoto = async () => {
      const token = localStorage.getItem("access_token");
      if (!token) return;

      try {
        const query = new URLSearchParams({ destination });
        const response = await fetch(
          `${API_URL}/images/destination?${query.toString()}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(`Image lookup failed with status ${response.status}`);
        }

        const data = await response.json();
        if (active) {
          setDestinationPhotoState({
            destination,
            photo: data.photo || null,
          });
        }
      } catch (error) {
        if (active && error.name !== "AbortError") {
          console.error("Could not load destination photo:", error);
        }
      }
    };

    loadDestinationPhoto();

    return () => {
      active = false;
      controller.abort();
    };
  }, [destination]);

  if (!tripPlan) {
    return (
      <aside className="custom-scrollbar hidden w-[350px] shrink-0 overflow-y-auto border-l border-[#e9eaf0] bg-white p-4 xl:block">
        <div className="flex h-full min-h-[400px] flex-col items-center justify-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-purple-50 text-[#9855e8]">
            <span className="text-xl">✈</span>
          </div>
          <h3 className="text-sm font-semibold text-gray-800">
            Your trip will appear here
          </h3>
          <p className="mt-2 max-w-[230px] text-xs leading-5 text-gray-400">
            Tell Triply where you want to go and your travel preferences.
          </p>
        </div>
      </aside>
    );
  }

  const duration =
    tripPlan.duration_days ??
    tripContext?.duration_days ??
    null;

  const budget =
    tripPlan.estimated_budget ??
    tripContext?.total_budget ??
    null;

  const currency =
    tripPlan.currency ??
    tripContext?.currency ??
    "";

  const itinerary = tripPlan.itinerary || tripPlan.days || [];
  const budgetBreakdown = tripPlan.budget_breakdown || {};
  const transportOptions = tripPlan.transport_options || [];
  const tips =
    tripPlan.travel_tips?.length > 0
      ? tripPlan.travel_tips
      : tripPlan.tips || [];

  return (
    <aside className="custom-scrollbar hidden w-[350px] shrink-0 overflow-y-auto border-l border-[#e9eaf0] bg-white p-4 xl:block">
      <div className="space-y-5">

        {/* Destination header */}
        <div>
          <p className="mb-1 text-xs font-medium uppercase tracking-wider text-[#9855e8]">
            Your destination
          </p>

          <h2 className="text-xl font-bold text-[#20232b]">
            {destination}
          </h2>

          {(duration || budget) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {duration !== null && (
                <span className="rounded-full bg-purple-50 px-3 py-1 text-xs text-[#9855e8]">
                  {duration} {duration === 1 ? "day" : "days"}
                </span>
              )}

              {budget !== null && (
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs text-gray-600">
                  Budget: {currency} {budget.toLocaleString()}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Overview */}
        {tripPlan.overview && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-gray-800">
              Overview
            </h3>
            <p className="text-xs leading-6 text-gray-500">
              {tripPlan.overview}
            </p>
          </div>
        )}

        {/* Itinerary */}
        {itinerary.length > 0 && (
          <div>
            {destinationPhoto && (
              <div className="mb-3">
                <a
                  href={destinationPhoto.photo_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View ${destination} photo on Unsplash`}
                  className="relative block h-36 w-full overflow-hidden rounded-xl"
                >
                  <Image
                    src={destinationPhoto.image_url}
                    alt={`${destination} travel`}
                    fill
                    sizes="350px"
                    className="object-cover"
                  />
                </a>
                <p className="mt-1.5 text-[10px] text-gray-400">
                  Photo by{" "}
                  <a
                    href={destinationPhoto.photographer_url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    {destinationPhoto.photographer_name}
                  </a>{" "}
                  on{" "}
                  <a
                    href={destinationPhoto.unsplash_url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline"
                  >
                    Unsplash
                  </a>
                </p>
              </div>
            )}

            <h3 className="mb-3 text-sm font-semibold text-gray-800">
              Your itinerary
            </h3>

            <div className="space-y-3">
              {itinerary.map((day, index) => (
                <div
                  key={day.day || index}
                  className="rounded-xl border border-[#e9eaf0] p-3"
                >
                  <h4 className="mb-2 text-xs font-semibold text-[#9855e8]">
                    {day.title || day.day || `Day ${index + 1}`}
                  </h4>

                  {day.activities?.map((activity, activityIndex) => (
                    <div
                      key={activityIndex}
                      className="mb-2 last:mb-0"
                    >
                      <p className="text-xs font-medium text-gray-700">
                        {typeof activity === "string"
                          ? activity
                          : activity.name || activity.title || "Activity"}
                      </p>

                      {typeof activity === "object" && activity.description && (
                        <p className="mt-1 text-xs leading-5 text-gray-400">
                          {activity.description}
                        </p>
                      )}
                    </div>
                  ))}

                  {day.description && (
                    <p className="text-xs leading-5 text-gray-500">
                      {day.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Budget breakdown */}
        {Object.keys(budgetBreakdown).length > 0 && (
          <div>
            <h3 className="mb-3 text-sm font-semibold text-gray-800">
              Budget breakdown
            </h3>

            <div className="space-y-2">
              {Object.entries(budgetBreakdown).map(([key, value]) => (
                <div
                  key={key}
                  className="flex justify-between gap-3 text-xs"
                >
                  <span className="capitalize text-gray-500">
                    {key.replaceAll("_", " ")}
                  </span>
                  <span className="font-medium text-gray-800">
                    {typeof value === "object"
                      ? JSON.stringify(value)
                      : value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Transport options */}
        <div>
          <h3 className="mb-3 text-sm font-semibold text-gray-800">
            Transport options
          </h3>

          {transportOptions.length > 0 ? (
            <ul className="space-y-2">
              {transportOptions.map((option, index) => (
                <li
                  key={`${option.mode || "transport"}-${index}`}
                  className="rounded-xl border border-[#e9eaf0] p-3 text-xs leading-5"
                >
                  {typeof option === "string" ? (
                    <p className="text-gray-600">{option}</p>
                  ) : (
                    <>
                      <p className="font-semibold text-[#292a31]">
                        {option.mode}
                        {option.provider && ` · ${option.provider}`}
                      </p>
                      {option.estimated_duration && (
                        <p className="mt-1 text-gray-500">
                          Duration: {option.estimated_duration}
                        </p>
                      )}
                      {option.estimated_fare && (
                        <p className="text-gray-500">
                          Estimated fare: {option.estimated_fare}
                        </p>
                      )}
                      {option.notes && (
                        <p className="mt-1 text-gray-500">{option.notes}</p>
                      )}
                      {option.booking_url?.startsWith("https://") && (
                        <a
                          href={option.booking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-block font-medium text-[#9250df] underline"
                        >
                          Booking information
                        </a>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-5 text-gray-400">
              No transport options were available for this route.
            </p>
          )}
        </div>

        {/* Travel tips */}
        <div>
          <h3 className="mb-2 text-sm font-semibold text-gray-800">
            Travel tips
          </h3>

          {tips.length > 0 ? (
            <ul className="space-y-2">
              {tips.map((tip, index) => (
                <li
                  key={index}
                  className="flex gap-2 text-xs leading-5 text-gray-500"
                >
                  <span className="text-[#9855e8]">•</span>
                  {typeof tip === "string" ? tip : JSON.stringify(tip)}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs leading-5 text-gray-400">
              No travel tips were included in this itinerary.
            </p>
          )}
        </div>

      </div>
    </aside>
  );
}