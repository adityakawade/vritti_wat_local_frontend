import SearchInput from "../../../components/ui/SearchInput.jsx";
import useDebouncedSearch from "../../../components/ui/useDebouncedSearch.js";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { campaignsForOrganization, loadCampaigns } from "../../../services/demoCampaigns.js";
import CampaignStatus from "../../campaigns/components/CampaignStatus.jsx";
import { searchText } from "../../../services/searchValues.js";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

const RecentCampaigns = () => {
  const [search, setSearch] = useState("");
  const query = useDebouncedSearch(searchText(search));
  const { settings } = useOutletContext();
  const matches = campaignsForOrganization(loadCampaigns(), settings.organizationId)
    .filter(({ name }) => searchText(name).includes(query)).slice(0, 10);

  return (
    <section className="section-panel">
      <div className="section-toolbar mb-3">
        <h2 id="recent-campaigns-heading" className="section-heading">Recent Campaigns</h2>
        <SearchInput label="Search campaigns" placeholder="Search campaigns" value={search} onChange={setSearch} className="w-full sm:w-52" />
      </div>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Recent campaign results">
        <table aria-labelledby="recent-campaigns-heading" className="data-table min-w-104">
          <thead>
            <tr>
              <th scope="col">Campaign</th>
              <th scope="col">Status</th>
              <th scope="col" className="text-right">Sent</th>
              <th scope="col" className="text-right">Cost</th>
            </tr>
          </thead>
          <tbody>
            {matches.map(({ id, name, status, sent, costInPaise }) => (
              <tr key={id}>
                <th scope="row" className="font-medium">{name || "Untitled campaign"}</th>
                <td><CampaignStatus status={status} /></td>
                <td className="text-right tabular-nums">{sent}</td>
                <td className="text-right tabular-nums">{currency.format(costInPaise / 100)}</td>
              </tr>
            ))}
            {matches.length === 0 && (
              <tr><td colSpan={4} className="empty-message">No campaigns match your search.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default RecentCampaigns;
