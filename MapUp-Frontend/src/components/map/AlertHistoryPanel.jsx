import { useState } from 'react';
import './AlertHistory.css';

export default function AlertHistoryPanel({ alerts = [] }) {
  const [selectedFilter, setSelectedFilter] = useState('ALL');

  const filteredAlerts = alerts.filter(alert => {
    if (selectedFilter === 'ALL') return true;
    return alert.status?.toUpperCase() === selectedFilter;
  });

  return (
    <div className="alert-history-container">
      <h3>Live Alert & Event Log</h3>
      
      {/* Filter Buttons */}
      <div className="filter-button-group">
        {['ALL', 'ACTIVE', 'BREACH', 'NORMAL'].map(filter => (
          <button
            key={filter}
            onClick={() => setSelectedFilter(filter)}
            className={`filter-btn ${selectedFilter === filter ? 'active' : ''}`}
          >
            {filter}
          </button>
        ))}
      </div>

      {/* Scrollable Alert List */}
      <div className="alert-list-scroll">
        {filteredAlerts.length === 0 ? (
          <p className="no-alerts">No alerts match this filter.</p>
        ) : (
          filteredAlerts.map((alert, index) => (
            <div key={index} className={`alert-card status-${alert.status?.toLowerCase()}`}>
              <div className="alert-header">
                <span className="vehicle-id">🚗 {alert.id}</span>
                <span className={`badge ${alert.status}`}>{alert.status}</span>
              </div>
              <div className="alert-details">
                <span>Lat: {alert.latitude?.toFixed(4)}, Lng: {alert.longitude?.toFixed(4)}</span>
                <span className="timestamp">
                  {new Date(alert.updated_at || Date.now).toLocaleTimeString()}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}