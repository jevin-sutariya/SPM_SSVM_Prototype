export function OwnerDashboard({ state }) {
  const listings = state.listings.filter((listing) => listing.ownerId === state.currentUserId && listing.status !== "deleted");
  const requests = state.requests.filter((request) => request.ownerId === state.currentUserId && request.status === "pending");
  return `<h1>Owner dashboard</h1><p class="muted">Manage your listings and incoming campus requests. You can also borrow with the same account.</p>
    <div class="grid">
      <article class="card"><h2>My Listings</h2><p class="muted">${listings.length} listing${listings.length === 1 ? "" : "s"} · ${listings.filter((listing) => listing.status === "active").length} active</p><a class="btn teal" href="#/listings">Manage listings</a></article>
      <article class="card"><h2>Incoming Requests</h2><p class="muted">${requests.length} pending request${requests.length === 1 ? "" : "s"} to review</p><a class="btn teal" href="#/requests">Review requests</a></article>
      <article class="card"><h2>Transactions</h2><p class="muted">Review booking cost summaries and payment status.</p><a class="btn ghost" href="#/transactions">View transactions</a></article>
      <article class="card owner-create-action"><h2>Create a listing</h2><p class="muted">Share something useful with the campus community.</p><a class="btn primary" href="#/listing/new">Create listing</a></article>
    </div>`;
}
