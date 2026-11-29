import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const demos = sqliteTable('demos', { id: text('id').primaryKey(), created: integer('created').notNull() });
export const businessProfiles=sqliteTable('business_profiles',{
 demo:text('demo').primaryKey(),name:text('name').notNull(),area:text('area').notNull(),
 publicToken:text('public_token').notNull().unique(),recoveryHash:text('recovery_hash').notNull().unique(),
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
 pausedAt:integer('paused_at'),created:integer('created').notNull(),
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
 serviceId:text('service_id'),consentAt:integer('consent_at'),active:integer('active').notNull().default(1),customerToken:text('customer_token').unique(),
});
export const events = sqliteTable('events', {
 id: text('id').primaryKey(), demo: text('demo').notNull(), slot: text('slot'), label: text('label').notNull(), at: integer('at').notNull(),
});
