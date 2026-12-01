export const inboxSeedId = "inbox-demo-v1";
export const inboxSeedSize = 120;
export const minute = 60_000;
export const day = 1440 * minute;
export const whatsappWindow = 24 * 60 * minute;

const firstNames = ["Aanya", "Dev", "Meera", "Ishan", "Nisha", "Rohan", "Tara", "Arjun", "Leena", "Vikram", "Riya", "Kabir"];
const lastNames = ["Mehta", "Rao", "Shah", "Menon", "Iyer", "Kapoor", "Patel", "Desai", "Bose", "Sethi"];
const areas = ["415", "617", "312", "206", "213", "303", "305", "404"];
const products = ["Metro backpack", "Cove desk lamp", "Ridge travel mug", "Harbor organizer", "Loop charging kit", "Aster floor lamp"];
const cities = ["Pune", "Mumbai", "Bengaluru", "Hyderabad", "Chennai", "Jaipur"];
const formatTime = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" });
export const inboxMessageTime = timestamp => formatTime.format(timestamp);
export const syntheticPhone = number => /^\+1[2-9]\d{2}55501\d{2}$/.test(number);

export const inboxCampaigns = [
  { id: inboxSeedId + ":launch", name: "Metro Collection launch", template: "Metro launch announcement",
    body: "Hi {{first_name}}, our Metro Collection is available this week. Reply here for sizes, colours or delivery options." },
  { id: inboxSeedId + ":weekend", name: "Weekend travel offer", template: "Weekend travel offer",
    body: "Hi {{first_name}}, the weekend travel bundle is available while supplies last. Reply for the offer details." },
  { id: inboxSeedId + ":feedback", name: "Delivery feedback check-in", template: "Delivery feedback check-in",
    body: "Hi {{first_name}}, how did your recent delivery go? Reply here if you need anything or want to share feedback." },
];

export function seedContact(index, now, campaign) {
  return {
    id: inboxSeedId + ":contact:" + index,
    name: firstNames[index % firstNames.length] + " " + lastNames[Math.floor(index / firstNames.length) % lastNames.length],
    phone: "+1" + areas[Math.floor(index / 100)] + "55501" + String(index % 100).padStart(2, "0"),
    consent: campaign || index % 4 !== 0 ? "opted_in" : "unknown",
    tags: [], createdAt: now - 30 * day, mockSource: inboxSeedId,
  };
}

const enquiry = [
  (product, city) => [
    "Hi, do you deliver to " + city + "? I found the " + product + " on your site.",
    "Yes, we deliver there. Which postcode should I use to check your delivery estimate?",
    "The postcode is for the city centre. Is collection an option too?",
    "Yes. You can choose collection at checkout. Home delivery usually takes two to four working days.",
    "Thanks. I will try collection.",
    "Could you tell me which ID I need to bring?",
  ],
  (product) => [
    "I am buying a " + product + " as a gift. Can I include a note?",
    "Yes, add your gift note during checkout. The package will arrive without a price slip.",
    "Can the recipient exchange it if needed?",
    "Yes, they can contact us with the order reference within 14 days.",
    "Great, that answers it.",
    "Is there a character limit on the note?",
  ],
  (_, city) => [
    "Is your " + city + " showroom open on Sunday?",
    "The showroom is open from 11 am to 5 pm on Sunday.",
    "Can I see samples before placing an order?",
    "Yes, the display samples are available. Ask for the home and travel display when you arrive.",
    "I will come in after lunch.",
    "Do I need to book a slot?",
  ],
];

const sales = [
  (product, city) => [
    "Could you quote for six units of the " + product + " for our office in " + city + "?",
    "I can share a written quote with shipping. Do you also need a tax invoice?",
    "Yes, please send the quote before I raise the purchase order.",
    "I have attached the estimate with the line items and delivery terms.",
    "Thanks, I have forwarded it to accounts.",
    "Could you hold that price through Friday?",
  ],
  (product) => [
    "Does the " + product + " come in charcoal? The one on the site looks lighter.",
    "Charcoal is in stock. I can share a photo under natural light so you can compare.",
    "That would help. Is the finish matte?",
    "Yes, it is matte. Here is the reference photo.",
    "That is the colour I was looking for.",
    "Can I order two in the same finish?",
  ],
  (product, city) => [
    "I spoke to someone about a " + product + " last week. Please confirm availability.",
    "There is stock available. Where should we deliver it?",
    city + ", please. I need the final price with shipping.",
    "I have attached the itemised estimate. Standard delivery is included.",
    "The estimate looks good.",
    "How long will the item stay reserved?",
  ],
];

const support = [
  (...[, , ticket]) => [
    "My parcel for order " + ticket + " is marked delivered, but it is not at reception.",
    "I will check the courier scan. Could you share a screenshot of the tracking page?",
    "I have attached the tracking screenshot.",
    "Thanks. The courier is checking the handover record and will update us within one working day.",
    "Reception has checked again and found it under the company name.",
    "All sorted now, thank you.",
  ],
  (product, _, ticket) => [
    "The " + product + " from order " + ticket + " arrived with a damaged box.",
    "Could you share a photo of the packaging and let me know whether the item is affected?",
    "Photo attached. There is a dent on the item too.",
    "I have noted that on your case. A replacement can be arranged after collection.",
    "Thursday morning works for collection.",
    "Will the courier bring a replacement carton?",
  ],
  (...[, , ticket]) => [
    "Could you check whether the refund for order " + ticket + " has been processed?",
    "Yes, it was released to the original payment method yesterday.",
    "My bank app has not shown it yet.",
    "It can take up to five working days. I have attached the refund confirmation for your records.",
    "I can see the refund now.",
    "Thanks for following up.",
  ],
];

const campaignReplies = [
  ["Thanks for the update. Could you share a little more detail?", "Of course. Are you checking availability, delivery, or something about a recent order?",
    "Availability, please. I am comparing options for next week.", "I can check the current options if you tell me the quantity.",
    "Thanks, I only need one for now."],
  ["Thanks for reaching out. Is it possible to speak to someone about this?", "Yes, I can help here. What would you like me to check?",
    "I need the details in writing before I decide.", "I will keep the information in this chat so you can refer back to it.",
    "Perfect. I will check this again tomorrow."],
  ["I received your WhatsApp message. Can you check my recent order?", "Happy to check. Please share the order reference without any payment information.",
    "I have sent the reference. The package has arrived now.", "Thanks for confirming. I have marked your delivery query resolved.",
    "That is everything, thank you."],
];

export function buildInboxConversation({ contact, sender, campaign, index, now, organizationId }) {
  const kind = campaign ? "campaign" : ["enquiry", "sales", "support"][index % 3];
  const product = products[(index + Math.floor(index / 3)) % products.length];
  const city = cities[(index * 5 + Math.floor(index / 4)) % cities.length];
  const scenario = Math.floor(index / 4) % 3;
  const closed = index % 5 === 4;
  const age = index % 6 === 1 ? (21 * 60 + index) * minute : index % 6 >= 4
    ? (29 * 60 + index * 13) * minute : (22 + index * 4) * minute;
  const id = inboxSeedId + ":conversation:" + contact.id;
  const firstName = (contact.name || "there").split(/\s+/)[0];
  const script = campaign
    ? [campaign.body.replaceAll("{{first_name}}", () => firstName), ...campaignReplies[scenario]]
    : { enquiry, sales, support }[kind][scenario](product, city, "VT-" + (43170 + index));
  const inbound = campaign ? [false, true, false, true, false, true] : [true, false, true, false, true, true];
  const unread = closed ? 0 : index % 4 === 0 ? 1 : !campaign && index % 4 === 1 ? 2 : 0;
  const firstTime = now - age - 40 * minute;
  const sentAt = campaign?.sentAt;
  const start = Math.max(firstTime, sentAt ? sentAt + 4 * minute : firstTime);
  const attachmentIndex = kind === "sales" ? 3 : kind === "support" ? scenario === 2 ? 3 : 2 : -1;
  const attachment = kind === "sales" ? scenario === 1 ? "charcoal-finish.jpg" : "quote-" + (9310 + index) + ".pdf"
    : scenario === 2 ? "refund-confirmation.pdf" : scenario === 0 ? "courier-tracking.png" : "packaging-photo.jpg";
  const messages = script.map((text, order) => {
    const from = inbound[order] ? "customer" : "agent";
    const timestamp = campaign && order === 0 ? sentAt : start + order * 8 * minute;
    const type = campaign && order === 0 ? "template" : order === attachmentIndex ? "media" : "text";
    return {
      id: id + ":" + order, from, timestamp, time: inboxMessageTime(timestamp), type,
      text: closed && order === script.length - 1 ? "That answers my question. Thanks for your help." : text,
      ...(type === "media" && { attachment }),
      ...(type === "template" && campaign.templateId && { templateId: campaign.templateId }),
      status: from === "customer" && order >= script.length - unread ? "received"
        : from === "agent" && order === 3 && index % 7 === 0 ? "delivered" : "read",
    };
  });
  const lastInboundAt = messages.findLast(message => message.from === "customer").timestamp;
  return {
    id, organizationId, contactId: contact.id, name: contact.name || firstName, phone: contact.phone,
    senderId: sender?.id, senderNumber: sender?.number, ...(campaign && { campaignId: campaign.id, campaign: campaign.name }),
    assignedTo: index % 3 === 1 ? "unassigned" : "me", status: closed ? "closed" : "open",
    replyMode: index % 11 === 5 ? "paused" : "manual", unread, optedIn: contact.consent === "opted_in",
    tags: contact.tags ?? [], notes: index % 4 === 2 ? [closed ? "Customer confirmed the outcome. Case closed."
      : "Continue the follow-up in this WhatsApp thread."] : [],
    messages, lastInboundAt, windowEndsAt: lastInboundAt + whatsappWindow, updatedAt: messages.at(-1).timestamp,
  };
}
