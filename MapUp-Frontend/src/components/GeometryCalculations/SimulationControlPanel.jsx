import  { useState } from 'react';

export function SimulationControlPanel({setSimulate}) {
  const [statusText, setStatusText] = useState('Idle');
  const [isLoading, setIsLoading] = useState(false);

  const handleStartSimulation = async () => {
    setIsLoading(true);
    setStatusText('Starting...');

    try {
      // Calls your Go backend endpoint
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8080'}/api/simulate/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to trigger simulation');
      }

      const data = await response.json();
      setStatusText('Simulation Running! 🚀');
      console.log(data.status);
      setSimulate(true);
    } catch (err) {
      console.error('Error starting simulation:', err);
      setStatusText('Failed to start');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 shadow-lg text-slate-200">
      <h4 className="text-xs font-semibold tracking-wider text-slate-400 uppercase mb-3">
        GPS Telemetry Controls
      </h4>
      
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={handleStartSimulation}
          disabled={isLoading}
          className="flex-1 bg-orange-600 hover:bg-orange-500 active:bg-orange-700 text-white font-medium py-2 px-4 rounded-lg transition-colors shadow-md disabled:opacity-50 text-sm"
        >
          {isLoading ? 'Triggering...' : 'Start GPS Simulation'}
        </button>
      </div>

      <div className="text-[11px] text-slate-400 mt-2 flex justify-between items-center">
        <span>Status:</span>
        <span className="font-semibold text-orange-400">{statusText}</span>
      </div>
    </div>
  );
}