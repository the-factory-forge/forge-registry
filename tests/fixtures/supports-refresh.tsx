import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";

import { SupportsPage, type SupportSort } from "@/components/plugins/supports";
import { createSupportsMock } from "@/showroom/supports/supports-mock";

import "../../src/styles/globals.css";

const { client } = createSupportsMock();
const { items, total } = await client.list({});

function Fixture() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [visit, setVisit] = useState(1);
  const [sort, setSort] = useState<SupportSort>();
  const [count, setCount] = useState(0);
  return (
    <>
      <button
        onClick={() => {
          setLoading(false);
          setError(false);
        }}
      >
        Finish loading
      </button>
      <button
        onClick={() => {
          setLoading(false);
          setError(true);
        }}
      >
        Fail loading
      </button>
      <button onClick={() => setVisit(visit + 1)}>Reopen queue</button>
      <output>Refreshes: {count}</output>
      <SupportsPage
        key={visit}
        client={client}
        tickets={loading && count === 0 ? [] : items}
        total={total}
        sort={sort}
        onSortChange={setSort}
        search=""
        page={1}
        loading={loading}
        error={error}
        onRetry={() => setLoading(true)}
        onSearchChange={() => {}}
        onPageChange={() => {}}
        getTicketHref={(ticket) => "#" + ticket.id}
        onRefresh={() => {
          setCount((value) => value + 1);
          setLoading(true);
        }}
      />
    </>
  );
}

createRoot(document.getElementById("factory-test-root")!).render(
  <StrictMode>
    <Fixture />
  </StrictMode>,
);
