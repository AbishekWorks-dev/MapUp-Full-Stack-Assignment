import { useEffect, useState } from "react";
import GeofenceMap from "../components/map/GeofenceMap";

import "../components/map/GeofenceMap.scss";
import { healthCheck } from "../services/api";
import SelectBox from "../components/SelectBox/SelectBox";
function Dashboard() {
  const [showTab, setShowTab] = useState("GEOFENCE BUILDER");

  const [serverUp, setServerUp] = useState({
    status: "DOWN",
    serverStatus: "Checking server...",
  });

  useEffect(() => {
    async function checkServer() {
      try {
        const data = await healthCheck();
        setServerUp({
          serverStatus: data?.message,
          status: data?.status == "UP" ? true : false,
        });
      } catch (err) {
        setServerUp({ serverStatus: err.message, status: false });
      }
    }

    checkServer();
  }, []);
  console.log("showTab",showTab)
  return (
    !!serverUp.status && (
      <div className="geofence-architect">
        <header className="gm-header">
          <div className="gm-brand">
            <div className="gm-brand-mark" aria-hidden="true">
              ⌁
            </div>
            <div className="gm-brand-copy">
              <div className="gm-brand-name">
                MAP<span>UP</span>
              </div>
              <div className="gm-brand-version">CORE · GEOFENCE BUILDER</div>
            </div>
            <SelectBox showTab={showTab} setShowTab={setShowTab} />
          </div>
          <div className="gm-header-meta">
            <div className="gm-status-chip">
              <i /> Fleet telemetry preview
            </div>
            <div className="gm-user-avatar">MA</div>
          </div>
        </header>
        <GeofenceMap showTab={showTab}/>
      </div>
    )
  );
}

export default Dashboard;
