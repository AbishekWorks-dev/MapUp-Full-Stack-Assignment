
const SelectBox = ({ showTab, setShowTab }) => {
  const suggestOption = [
    { tab: "GEOFENCE BUILDER", title: "GEOFENCE BUILDER" },
    { tab: "REGISTER ASSETS", title: "REGISTER ASSETS" },
    { tab: "REPORTS", title: "REPORTS" },
  ];
  return (
    <section className="gm-header-form-section">
      {suggestOption?.map((d) => (
        <div className="gm-mode-switch">
          <button
            type="button"
            className={showTab === d?.tab ? "active" : ""}
            onClick={() => setShowTab(d?.title)}
          >
             {d?.title}
          </button>
        </div>
      ))}
    </section>
  );
};

export default SelectBox;
