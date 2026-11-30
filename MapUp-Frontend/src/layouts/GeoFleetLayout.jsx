import { NavLink, Outlet } from "react-router-dom";

const NAV_ITEMS = [
  {
    to: "/geofences",
    path: "geofences",
    label: "Geofences",
    icon: "location_on",
    header: "Geofences",
  },
  {
    to: "/live-map-and-alerts",
    path: "live-map-and-alerts",
    label: "Live Map & Alerts",
    icon: "map",
  },

  {
    to: "/vehicles",
    path: "vehicles",
    label: "Vehicles",
    icon: "directions_car",
    header: "Vehicle Tracking",
  },
  {
    to: "/history",
    path: "history",
    label: "Violation History",
    icon: "notifications_active",
    header: "Vehicle Tracking",
  },
  {
    to: "/alert",
    path: "alert",
    label: "Live Alert Stream & Violation Log",
    icon: "history_toggle_off",
    header: "Vehicle Tracking",
  },
];

export default function GeoFleetLayout({ isWebSocket }) {
  return (
    <div className="bg-surface font-body-md text-body-md text-on-surface min-h-screen">
      <aside className="fixed left-0 top-0 h-full w-64 bg-primary-container z-[1000] flex flex-col pt-space-lg pb-space-xl">
        <div className="px-space-lg mb-space-xl flex items-center gap-space-sm">
          <span className="material-symbols-outlined text-secondary-container">
            radar
          </span>
          <span className="font-headline-sm text-headline-sm text-on-primary tracking-tight">
            GeoFleet
          </span>
        </div>

        <nav
          className="flex-1 px-space-md space-y-space-xs"
          data-active-classes="bg-secondary text-on-secondary font-semibold"
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              data-path={item.path}
              className={({ isActive }) =>
                `flex items-center px-space-md py-space-sm rounded-lg transition-colors font-label-md text-label-md ${
                  isActive
                    ? "bg-secondary text-on-secondary font-semibold"
                    : "text-primary-fixed hover:bg-primary hover:text-on-primary"
                }`
              }
            >
              <span className="material-symbols-outlined mr-space-md">
                {item.icon}
              </span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <header className="fixed top-0 left-64 right-0 h-16 bg-surface/80 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.04)] z-40 flex items-center justify-between px-space-xl">
        <div className="font-title-md text-title-md text-on-surface">
          Geofencing &amp; Vehicle Tracking
        </div>

        <div className="flex items-center gap-space-md">
          <div
            className={`inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full font-label-sm text-label-sm ${
              isWebSocket
                ? "bg-secondary-fixed text-on-secondary-fixed-variant"
                : "bg-red-100 text-red-800"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isWebSocket ? "bg-secondary" : "bg-red-600"
              }`}
            />
            <span>ws/alerts</span>
          </div>
          {/* <div className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-secondary-fixed text-on-secondary-fixed-variant font-label-sm text-label-sm">
            <span className="w-2 h-2 rounded-full bg-secondary" />
            <span> ws/alerts</span>
          </div> */}
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center">
            <span className="material-symbols-outlined text-on-primary text-[18px]">
              person
            </span>
          </div>
        </div>
      </header>
      <main className="ml-64">
        <Outlet />
      </main>
    </div>
  );
}
