import { toast } from "react-toastify";
import { AlertToastContent } from "./AlertToast";

export const dispatchTelemetryAlert = (payload, onTrackOnMap) => {
  const isRestricted = payload?.geofence?.category === "restricted_zone";

  const isExit = payload?.event_type === "exit";
  const isEntry = payload?.event_type === "entry";
  const isSuccess = payload?.event_type === "success";
  const isError = payload?.event_type === "error";
  const renderToast = ({ closeToast }) => (
    <AlertToastContent
      payload={payload}
      closeToast={closeToast}
      onTrackOnMap={onTrackOnMap}
    />
  );

  if (isRestricted) {
    toast.error(renderToast, {
      autoClose: false,
      closeOnClick: false,
    });
  } else if (isExit) {
    toast.info(renderToast, {
      autoClose: 5000,
      closeOnClick: false,
    });
  } else if (isEntry) {
    toast.warning(renderToast, {
      autoClose: 5000,
      closeOnClick: false,
    });
  } else if (isSuccess) {
    toast.info(renderToast, {
      autoClose: 5000,
      closeOnClick: false,
    });
  } else if (isError) {
    toast.error(renderToast, {
      autoClose: false,
      closeOnClick: false,
    });
  }
};
