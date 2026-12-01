import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const demos = sqliteTable('demos', { id: text('id').primaryKey(), created: integer('created').notNull() });
export const businessProfiles=sqliteTable('business_profiles',{
 demo:text('demo').primaryKey(),name:text('name').notNull(),area:text('area').notNull(),
 publicToken:text('public_token').notNull().unique(),recoveryHash:text('recovery_hash').notNull().unique(),
 address:text('address'),phone:text('phone'),ownerEmail:text('owner_email'),
});
export const services=sqliteTable('services',{
 id:text('id').primaryKey(),demo:text('demo').notNull(),name:text('name').notNull(),category:text('category').notNull(),
 duration:integer('duration').notNull(),price:integer('price').notNull(),active:integer('active').notNull().default(1),
});
export const publicCache = sqliteTable('public_cache',{key:text('key').primaryKey(),payload:text('payload').notNull(),expires:integer('expires').notNull()});
export const slotLinks = sqliteTable('slot_links',{token:text('token').primaryKey(),slot:text('slot').notNull().unique(),created:integer('created').notNull()});
export const depositRescues = sqliteTable('deposit_rescues', {
 slot: text('slot').primaryKey(), customerToken: text('customer_token').notNull().unique(),
 deposit: integer('deposit').notNull(), mode: text('mode').notNull(), status: text('status').notNull(),
 payment: text('payment'), refund: text('refund'), refundAttempt: integer('refund_attempt').notNull().default(0),
 created: integer('created').notNull(),
});
export const autoCampaigns = sqliteTable('auto_campaigns', {
 slot:text('slot').primaryKey(),status:text('status').notNull(),windowSeconds:integer('window_seconds').notNull(),
 pausedAt:integer('paused_at'),created:integer('created').notNull(),lastTick:integer('last_tick').notNull().default(0),
});
export const autoOffers = sqliteTable('auto_offers', {
 id:text('id').primaryKey(),slot:text('slot').notNull(),request:text('request').notNull(),name:text('name').notNull(),
 position:integer('position').notNull(),status:text('status').notNull(),token:text('token').notNull().unique(),
 expiresAt:integer('expires_at'),reason:text('reason'),hold:text('hold'),
},table=>[uniqueIndex('auto_offer_request_identity').on(table.slot,table.request)]);
export const slots = sqliteTable('slots', {
 id: text('id').primaryKey(), demo: text('demo').notNull(), business: text('business').notNull(),
 service: text('service').notNull(), category: text('category').notNull(), area: text('area').notNull(),
 date: text('date').notNull(), time: text('time').notNull(), duration: integer('duration').notNull(),
 price: integer('price').notNull(), original: integer('original').notNull(), status: text('status').notNull(),
 customer: text('customer'), hold: text('hold'), holdUntil: integer('hold_until'), checkout: text('checkout'),
 payment: text('payment'), mode: text('mode'), refund: text('refund'), connected: integer('connected').notNull().default(0),
 source: text('source').notNull().default('partner'), sourceKey: text('source_key'), checkedAt: integer('checked_at'),
 serviceId:text('service_id'),
}, table => [uniqueIndex('slot_source_identity').on(table.demo,table.source,table.sourceKey)]);
export const requests = sqliteTable('requests', {
 id: text('id').primaryKey(), demo: text('demo').notNull(), name: text('name').notNull(), category: text('category').notNull(),
 area: text('area').notNull(), date: text('date').notNull(), start: text('start').notNull(), end: text('end').notNull(), budget: integer('budget').notNull(),
 serviceId:text('service_id'),consentAt:integer('consent_at'),active:integer('active').notNull().default(1),customerToken:text('customer_token').unique(),dateTo:text('date_to'),vip:integer('vip').notNull().default(0),contactEmail:text('contact_email'),
});
export const events = sqliteTable('events', {
 id: text('id').primaryKey(), demo: text('demo').notNull(), slot: text('slot'), label: text('label').notNull(), at: integer('at').notNull(),
});

export const whatsappSubscriptions=sqliteTable('whatsapp_subscriptions',{
 request:text('request').primaryKey(),phone:text('phone'),consentedAt:integer('consented_at'),connectedAt:integer('connected_at'),lastInbound:integer('last_inbound'),
});
export const notificationOutbox=sqliteTable('notification_outbox',{
 offer:text('offer').primaryKey(),request:text('request').notNull(),status:text('status').notNull(),providerId:text('provider_id').unique(),
 errorCode:text('error_code'),attempts:integer('attempts').notNull().default(0),leaseUntil:integer('lease_until'),nextAttempt:integer('next_attempt').notNull().default(0),
 created:integer('created').notNull(),updated:integer('updated').notNull(),
});
export const notificationReceipts=sqliteTable('notification_receipts',{
 id:text('id').primaryKey(),status:text('status').notNull(),rank:integer('rank').notNull(),errorCode:text('error_code'),at:integer('at').notNull(),
});
export const workerState=sqliteTable('worker_state',{
 key:text('key').primaryKey(),value:text('value').notNull(),at:integer('at').notNull(),
});
export const jobTokens=sqliteTable('job_tokens',{
 id:text('id').primaryKey(),expires:integer('expires').notNull(),
});
export const inboundMessages=sqliteTable('inbound_messages',{
 id:text('id').primaryKey(),received:integer('received').notNull(),
});
export const emailSubscriptions=sqliteTable('email_subscriptions',{
 request:text('request').primaryKey(),email:text('email').notNull(),consentedAt:integer('consented_at'),unsubscribeToken:text('unsubscribe_token').notNull().unique(),
});
export const emailOutbox=sqliteTable('email_outbox',{
 offer:text('offer').primaryKey(),request:text('request').notNull(),status:text('status').notNull(),providerId:text('provider_id'),
 errorCode:text('error_code'),attempts:integer('attempts').notNull().default(0),leaseUntil:integer('lease_until'),nextAttempt:integer('next_attempt').notNull().default(0),
 created:integer('created').notNull(),updated:integer('updated').notNull(),
});
