import { sql } from "drizzle-orm"
import {
    bigint,
    boolean,
    check,
    customType,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    uniqueIndex,
    uuid,
    varchar,
} from "drizzle-orm/pg-core"

// Users table (compatible with BetterAuth)
export const users = pgTable(
    "users",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        email: varchar("email", { length: 255 }).notNull().unique(),
        emailVerified: boolean("email_verified").notNull().default(false),
        name: varchar("name", { length: 255 }),
        image: varchar("image", { length: 500 }),
        username: varchar("username", { length: 255 }),
        profilePicture: varchar("profile_picture", { length: 500 }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        emailIdx: uniqueIndex("users_email_idx").on(table.email),
        usernameIdx: index("users_username_idx").on(table.username),
    })
)

// Accounts table (for OAuth providers - required by BetterAuth)
export const accounts = pgTable(
    "accounts",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        providerId: varchar("provider_id", { length: 255 }).notNull(),
        accountId: varchar("account_id", { length: 255 }).notNull(),
        accessToken: text("access_token"),
        refreshToken: text("refresh_token"),
        idToken: text("id_token"),
        accessTokenExpiresAt: timestamp("access_token_expires_at", {
            withTimezone: true,
        }),
        refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
            withTimezone: true,
        }),
        scope: text("scope"),
        password: text("password"),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        userIdIdx: index("accounts_user_id_idx").on(table.userId),
        providerIdIdx: index("accounts_provider_id_idx").on(table.providerId),
        providerAccountIdx: uniqueIndex("accounts_provider_account_idx").on(
            table.providerId,
            table.accountId
        ),
    })
)

// Sessions table (required by BetterAuth)
export const sessions = pgTable(
    "sessions",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        token: varchar("token", { length: 255 }).notNull().unique(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        ipAddress: varchar("ip_address", { length: 255 }),
        userAgent: text("user_agent"),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        userIdIdx: index("sessions_user_id_idx").on(table.userId),
        tokenIdx: uniqueIndex("sessions_token_idx").on(table.token),
    })
)

// Verification table (for email verification - required by BetterAuth)
export const verification = pgTable(
    "verification",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        identifier: text("identifier").notNull(),
        value: text("value").notNull(),
        expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        identifierIdx: index("verification_identifier_idx").on(table.identifier),
    })
)

// Conversations table
export const conversations = pgTable(
    "conversations",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        summary: text("summary"),
        compactedMessageCount: integer("compacted_message_count").notNull().default(0),
        compactedThroughMessageId: uuid("compacted_through_message_id"),
        compactionCount: integer("compaction_count").notNull().default(0),
        summaryUpdatedAt: timestamp("summary_updated_at", { withTimezone: true }),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        userIdIdx: index("conversations_user_id_idx").on(table.userId),
        updatedAtIdx: index("conversations_updated_at_idx").on(table.updatedAt),
    })
)

// Messages table
export const messages = pgTable(
    "messages",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        conversationId: uuid("conversation_id")
            .notNull()
            .references(() => conversations.id, { onDelete: "cascade" }),
        userMessage: text("user_message").notNull(),
        botResponse: text("bot_response").notNull(),
        timestamp: timestamp("timestamp", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => ({
        userIdIdx: index("messages_user_id_idx").on(table.userId),
        conversationIdIdx: index("messages_conversation_id_idx").on(table.conversationId),
        timestampIdx: index("messages_timestamp_idx").on(table.timestamp),
        userConversationIdx: index("messages_user_conversation_idx").on(
            table.userId,
            table.conversationId
        ),
    })
)

export const documents = pgTable(
    "documents",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        conversationId: uuid("conversation_id")
            .notNull()
            .references(() => conversations.id, { onDelete: "cascade" }),
        name: text("name").notNull(),
        content: text("content").notNull(),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => [index("documents_scope_idx").on(table.userId, table.conversationId)]
)

const halfVector = customType<{ data: number[]; driverData: string }>({
    dataType: () => "halfvec",
    toDriver: (values) => JSON.stringify(values),
    fromDriver: (value) => JSON.parse(value),
})
const searchVector = customType<{ data: string }>({ dataType: () => "tsvector" })

export const retrievalChunks = pgTable(
    "retrieval_chunks",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        messageId: uuid("message_id").references(() => messages.id, { onDelete: "cascade" }),
        documentId: uuid("document_id").references(() => documents.id, { onDelete: "cascade" }),
        conversationId: uuid("conversation_id")
            .notNull()
            .references(() => conversations.id, { onDelete: "cascade" }),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        content: text("content").notNull(),
        isUserMessage: boolean("is_user_message"),
        chunkIndex: integer("chunk_index").notNull(),
        strategy: text("strategy").notNull(),
        search: searchVector("search").generatedAlwaysAs(sql`to_tsvector('english', content)`),
        embeddingModel: varchar("embedding_model", { length: 255 }),
        embedding: halfVector("embedding"),
        createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    },
    (table) => [
        check(
            "chunk_source",
            sql`num_nonnulls(message_id, document_id) = 1 AND (message_id IS NULL) = (is_user_message IS NULL)`
        ),
        check("chunk_vector", sql`(embedding IS NULL) = (embedding_model IS NULL)`),
        uniqueIndex("chunks_message_idx").on(
            table.messageId,
            table.isUserMessage,
            table.chunkIndex
        ),
        uniqueIndex("chunks_document_idx").on(table.documentId, table.chunkIndex),
        index("chunks_scope_idx").on(table.userId, table.conversationId),
        index("chunks_search_idx").using("gin", table.search),
    ]
)

// TypeScript types
export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert

export type Account = typeof accounts.$inferSelect
export type NewAccount = typeof accounts.$inferInsert

export type Session = typeof sessions.$inferSelect
export type NewSession = typeof sessions.$inferInsert

export type Verification = typeof verification.$inferSelect
export type NewVerification = typeof verification.$inferInsert

export type Conversation = typeof conversations.$inferSelect
export type NewConversation = typeof conversations.$inferInsert

export type Message = typeof messages.$inferSelect
export type NewMessage = typeof messages.$inferInsert

export const passkeys = pgTable(
    "passkeys",
    {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id")
            .notNull()
            .references(() => users.id, { onDelete: "cascade" }),
        name: text("name"),
        publicKey: text("public_key").notNull(),
        credentialID: text("credential_id").notNull().unique(),
        counter: integer("counter").notNull(),
        deviceType: text("device_type").notNull(),
        backedUp: boolean("backed_up").notNull(),
        transports: text("transports"),
        createdAt: timestamp("created_at", { withTimezone: true }),
        aaguid: text("aaguid"),
    },
    (table) => ({ userIdx: index("passkeys_user_idx").on(table.userId) })
)

export const rateLimits = pgTable("auth_rate_limits", {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    count: integer("count").notNull(),
    lastRequest: bigint("last_request", { mode: "number" }).notNull(),
})
