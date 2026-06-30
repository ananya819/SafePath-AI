import { useState } from "react";
import axios from "axios";

export default function RoutePlanner({ setRoute }) {

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  async function findRoute() {

    if (!from || !to) {
      alert("Enter both locations");
      return;
    }

    try {

      // 🔹 Get start location
      const startRes = await axios.get(
        "https://nominatim.openstreetmap.org/search",
        {
          params: {
            format: "json",
            q: from
          }
        }
      );

      // 🔹 Get end location
      const endRes = await axios.get(
        "https://nominatim.openstreetmap.org/search",
        {
          params: {
            format: "json",
            q: to
          }
        }
      );

      const start = startRes.data[0];
      const end = endRes.data[0];

      if (!start || !end) {
        alert("Location not found");
        return;
      }

      // 🔥 Convert to clean numeric coordinates
      const routeData = {
        start: {
          lat: parseFloat(start.lat),
          lng: parseFloat(start.lon),
        },
        end: {
          lat: parseFloat(end.lat),
          lng: parseFloat(end.lon),
        }
      };

      // 🔥 SEND TO MAP (Google Maps style connection)
      setRoute(routeData);

      console.log("ROUTE CREATED:", routeData);
      alert("Route generated ✅");

    } catch (err) {
      console.error(err);
      alert("Error finding route");
    }
  }

  return (
    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[1500]">

      <div className="bg-slate-900/95 backdrop-blur-sm rounded-2xl shadow-xl px-3 py-3 w-[600px] max-w-[calc(100vw-2rem)]">

        <div className="flex items-center gap-2 min-w-0">

          {/* From */}
          <div className="relative flex-1 min-w-[80px]">

            <svg
              className="absolute left-[11px] top-1/2 -translate-y-1/2 pointer-events-none shrink-0"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="2"
            >
              <circle cx="12" cy="12" r="4" />
              <circle cx="12" cy="12" r="9" />
            </svg>

            <input
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              placeholder="From"
              className="
              w-full
              bg-slate-800
              rounded-xl
              pl-[34px]
              pr-3
              py-3
              text-sm
              text-white
              placeholder-slate-500
              outline-none
              focus:bg-slate-700
              focus:ring-2
              focus:ring-blue-500/40
              "
            />

          </div>

          {/* Arrow */}
          <svg
            className="shrink-0 text-slate-500"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M5 12h14M13 6l6 6-6 6" />
          </svg>

          {/* To */}
          <div className="relative flex-1 min-w-[80px]">

            <svg
              className="absolute left-[11px] top-1/2 -translate-y-1/2 pointer-events-none shrink-0"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#f87171"
              strokeWidth="2"
            >
              <path d="M12 2C8.686 2 6 4.686 6 8c0 4.5 6 12 6 12s6-7.5 6-12c0-3.314-2.686-6-6-6z" />
              <circle cx="12" cy="8" r="2" />
            </svg>

            <input
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="To"
              className="
              w-full
              bg-slate-800
              rounded-xl
              pl-[34px]
              pr-3
              py-3
              text-sm
              text-white
              placeholder-slate-500
              outline-none
              focus:bg-slate-700
              focus:ring-2
              focus:ring-blue-500/40
              "
            />

          </div>

          {/* Route Button */}
          <button
            onClick={findRoute}
            className="
            shrink-0
            bg-green-600
            hover:bg-green-700
            active:bg-green-800
            rounded-xl
            px-5
            py-3
            text-sm
            font-medium
            text-white
            whitespace-nowrap
            transition-colors
            "
          >
            Route
          </button>

        </div>

      </div>

    </div>
  );
}