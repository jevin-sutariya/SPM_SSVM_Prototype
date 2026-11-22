export function Home({ state }) {
  const signedIn = Boolean(state.currentUserId);
  return `<section class="hero card">
    <p class="eyebrow">Campus sharing, made simple</p>
    <h1>Borrow what you need.<br><span>Share what you have.</span></h1>
    <p>Find trusted items from your campus community. Borrow or rent gear, coordinate handovers, and keep every booking in one place.</p>
    <div class="actions">${signedIn
      ? '<a class="btn primary" href="#/browse">Browse items</a><a class="btn ghost" href="#/bookings">My bookings</a>'
      : '<a class="btn primary" href="#/login">Sign in</a><a class="btn ghost" href="#/register">Create account</a>'}</div>
  </section>
  <div class="grid feature-grid">
    <article class="card"><h2>Campus community</h2><p class="muted">Find useful items shared by people in your campus community.</p></article>
    <article class="card"><h2>Clear handovers</h2><p class="muted">Private exchange codes and checklists support both pickup and return.</p></article>
    <article class="card"><h2>Transparent costs</h2><p class="muted">Review rental fees, service fees, and security deposits before sending a request.</p></article>
  </div>
  <p class="small muted">Payments and identity checks are not processed through BorrowIT at this time.</p>`;
}
