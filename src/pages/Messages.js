import { escapeHtml } from "../utils/html.js";

export function Messages({ state }) {
  const rows = (state.messages || []).filter((message) =>
    message.senderId === state.currentUserId || message.recipientId === state.currentUserId
  );
  const partners = new Map();
  rows.forEach((message) => {
    const partnerId = message.senderId === state.currentUserId ? message.recipientId : message.senderId;
    if (!partners.has(partnerId)) partners.set(partnerId, []);
    partners.get(partnerId).push(message);
  });
  const conversations = [...partners.entries()].map(([partnerId, messages]) => {
    const sorted = [...messages].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const partner = state.users.find((user) => user.id === partnerId);
    const listing = state.listings.find((item) => item.id === sorted[0].listingId);
    return { partnerId, partner, listing, messages: sorted };
  });
  return `<h1>Messages</h1>
    <div class="messages-layout">
      <aside class="conversation-list">
        <div class="field"><label for="message-search">Search conversations</label><input id="message-search" data-message-search type="search" placeholder="Name, email, item or keyword"></div>
        ${conversations.length ? conversations.map(({ partnerId, partner, listing, messages }) => `
          <button class="conversation-row" type="button" data-action="open-conversation" data-partner="${escapeHtml(partnerId)}">
            <img src="${escapeHtml(partner?.profilePhoto || './img/profile/default/avatar.svg')}" alt="">
            <span><strong>${escapeHtml(partner?.name || "Campus member")}</strong>
              ${listing ? `<small>${escapeHtml(listing.name)}</small>` : ""}
              <em>${escapeHtml(messages[0].body)}</em></span>
            ${messages.some((message) => message.status === "Unread" && message.senderId !== state.currentUserId) ? '<b class="unread-dot" aria-label="Unread"></b>' : ""}
          </button>`).join("") : '<div class="empty">No conversations yet.</div>'}
      </aside>
      <section class="conversation-panel" data-conversation-panel>
        <div class="empty">Select a conversation or start a new message.</div>
      </section>
    </div>
    <section class="card new-message-card">
      <h2>Start a conversation</h2>
      <form data-form="send-message" novalidate>
        <div class="field"><label for="message-recipient-search">Find recipient</label><input id="message-recipient-search" name="recipientSearch" placeholder="Name or email" list="recipient-options"></div>
        <datalist id="recipient-options">${state.users.filter((user) => user.id !== state.currentUserId).map((user) => `<option value="${escapeHtml(user.email)}">${escapeHtml(user.name)}</option>`).join("")}</datalist>
        <div class="field"><label for="message-recipient">Recipient user ID</label><input id="message-recipient" name="recipientId" required></div>
        <div class="field"><label for="message-listing">Listing ID</label><input id="message-listing" name="listingId" required></div>
        <div class="field"><label for="message-body">Message</label><textarea id="message-body" name="body" maxlength="2000" required></textarea></div>
        <div class="error-text" data-error role="alert"></div>
        <button class="btn teal">Send message</button>
      </form>
    </section>`;
}
