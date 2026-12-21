CREATE TABLE IF NOT EXISTS "documents" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "user_id" uuid NOT NULL,
    "conversation_id" uuid NOT NULL,
    "name" text NOT NULL,
    "content" text NOT NULL,
    "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "retrieval_chunks" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "message_id" uuid,
    "document_id" uuid,
    "conversation_id" uuid NOT NULL,
    "user_id" uuid NOT NULL,
    "content" text NOT NULL,
    "is_user_message" boolean,
    "chunk_index" integer NOT NULL,
    "strategy" text NOT NULL,
    "search" "tsvector" GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
    "embedding_model" varchar(255),
    "embedding" "halfvec",
    "created_at" timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT "chunk_source" CHECK (num_nonnulls(message_id, document_id) = 1 AND (message_id IS NULL) = (is_user_message IS NULL)),
    CONSTRAINT "chunk_vector" CHECK ((embedding IS NULL) = (embedding_model IS NULL))
);
--> statement-breakpoint
-- Carry forward old vectors and also index turns whose provider call failed.
INSERT INTO retrieval_chunks (message_id, user_id, conversation_id, content, is_user_message,
    chunk_index, strategy, embedding_model, embedding, created_at)
SELECT m.id, m.user_id, m.conversation_id, coalesce(e.content, left(part.body, 8000)),
    part.is_user, 0, 'whole', e.embedding_model, e.embedding, m.timestamp
FROM messages m
CROSS JOIN LATERAL (VALUES (true, m.user_message), (false, m.bot_response)) part(is_user, body)
LEFT JOIN message_embeddings e ON e.message_id = m.id AND e.is_user_message = part.is_user
    AND e.user_id = m.user_id AND e.conversation_id = m.conversation_id;
--> statement-breakpoint
DROP TABLE "message_embeddings";--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "documents" ADD CONSTRAINT "documents_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "retrieval_chunks" ADD CONSTRAINT "retrieval_chunks_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "retrieval_chunks" ADD CONSTRAINT "retrieval_chunks_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "retrieval_chunks" ADD CONSTRAINT "retrieval_chunks_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
    ALTER TABLE "retrieval_chunks" ADD CONSTRAINT "retrieval_chunks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "documents_scope_idx" ON "documents" USING btree ("user_id","conversation_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "chunks_message_idx" ON "retrieval_chunks" USING btree ("message_id","is_user_message","chunk_index");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "chunks_document_idx" ON "retrieval_chunks" USING btree ("document_id","chunk_index");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chunks_scope_idx" ON "retrieval_chunks" USING btree ("user_id","conversation_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "chunks_search_idx" ON "retrieval_chunks" USING gin ("search");
