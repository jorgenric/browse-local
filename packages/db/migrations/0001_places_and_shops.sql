CREATE TYPE "public"."fit_tier" AS ENUM('core', 'review', 'out');--> statement-breakpoint
CREATE TYPE "public"."item_tag" AS ENUM('New', 'Staff pick', 'Local maker', 'Seasonal', 'Just back in');--> statement-breakpoint
CREATE TYPE "public"."page_status" AS ENUM('stub', 'claimed', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."photo_kind" AS ENUM('storefront', 'interior', 'owner', 'item', 'logo');--> statement-breakpoint
CREATE TYPE "public"."photo_status" AS ENUM('live', 'hidden');--> statement-breakpoint
CREATE TYPE "public"."presence" AS ENUM('storefront', 'market', 'studio', 'online');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('unconfirmed', 'listed', 'dismissed');--> statement-breakpoint
CREATE TYPE "public"."shop_source" AS ENUM('seed', 'import', 'owner', 'suggestion', 'admin');--> statement-breakpoint
CREATE TABLE "categories" (
	"id" text PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"carries" text NOT NULL,
	"examples" text[] DEFAULT '{}' NOT NULL,
	"aliases" text[] DEFAULT '{}' NOT NULL,
	"color" text NOT NULL,
	"glyphs" text[] DEFAULT '{}' NOT NULL,
	"added_by_admins" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "collection_categories" (
	"collection_id" uuid NOT NULL,
	"category_id" text NOT NULL,
	CONSTRAINT "collection_categories_collection_id_category_id_pk" PRIMARY KEY("collection_id","category_id")
);
--> statement-breakpoint
CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"note" text,
	"neighborhood_id" uuid,
	"live" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collections_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "districts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"official_name" text,
	"named" boolean DEFAULT true NOT NULL,
	"intro" text,
	"coverage_note" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "districts_slug_unique" UNIQUE("slug"),
	CONSTRAINT "districts_slug_not_reserved" CHECK (slug NOT IN ('shop', 'streets', 'search', 'admin', 'add', 'suggest', 'signin', 'activity', 'terms', 'credits', 'health'))
);
--> statement-breakpoint
CREATE TABLE "featured_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"title" text NOT NULL,
	"caption" text,
	"tag" "item_tag",
	"photo_id" uuid,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "hidden_blocks" (
	"slug" text PRIMARY KEY NOT NULL,
	"hidden_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "instance_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"site_name" text DEFAULT 'Browse Local' NOT NULL,
	"community_name" text NOT NULL,
	"community_slug" text NOT NULL,
	"region" text NOT NULL,
	"region_code" text,
	"country" text DEFAULT 'us' NOT NULL,
	"time_zone" text NOT NULL,
	"registry_name" text,
	"registry_url" text,
	"boundary_source" text,
	"geocoder" jsonb,
	"other_communities" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "instance_settings_single_row" CHECK ("instance_settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE "neighborhoods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"district_id" uuid,
	"aliases" text[] DEFAULT '{}' NOT NULL,
	"boundary" geometry(MultiPolygon, 4326),
	"intro" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "neighborhoods_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"shop_id" uuid NOT NULL,
	"kind" "photo_kind" NOT NULL,
	"storage_key" text NOT NULL,
	"width" integer,
	"height" integer,
	"caption" text,
	"credit" jsonb,
	"status" "photo_status" DEFAULT 'live' NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_content" (
	"shop_id" uuid PRIMARY KEY NOT NULL,
	"tagline" text,
	"story" text[] DEFAULT '{}' NOT NULL,
	"owner_line" text,
	"known_for" text[] DEFAULT '{}' NOT NULL,
	"unexpected" text[] DEFAULT '{}' NOT NULL,
	"more_items" text[] DEFAULT '{}' NOT NULL,
	"visit" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"theme" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"published_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shopping_blocks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"street" text NOT NULL,
	"from_number" integer NOT NULL,
	"to_number" integer NOT NULL,
	"name" text NOT NULL,
	"short_name" text NOT NULL,
	"business_area" text,
	"blurb" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shopping_blocks_slug_unique" UNIQUE("slug"),
	CONSTRAINT "shopping_blocks_range" CHECK ("shopping_blocks"."to_number" > "shopping_blocks"."from_number")
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"source" "shop_source" NOT NULL,
	"review_status" "review_status" DEFAULT 'unconfirmed' NOT NULL,
	"page_status" "page_status" DEFAULT 'stub' NOT NULL,
	"presence" "presence" DEFAULT 'storefront' NOT NULL,
	"category_id" text NOT NULL,
	"kind" text,
	"neighborhood_id" uuid,
	"street_number" integer,
	"street" text,
	"place" text,
	"city" text,
	"postcode" text,
	"lat" double precision,
	"lon" double precision,
	"location" geometry(Point, 4326) GENERATED ALWAYS AS (CASE WHEN lon IS NOT NULL AND lat IS NOT NULL THEN ST_SetSRID(ST_MakePoint(lon, lat), 4326) END) STORED,
	"phone" text,
	"website" text,
	"social" text[] DEFAULT '{}' NOT NULL,
	"hours" text,
	"wheelchair" text,
	"independent" boolean,
	"fit" "fit_tier",
	"fit_reason" text,
	"osm_url" text,
	"fact_sources" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"seed_sources" text[] DEFAULT '{}' NOT NULL,
	"seed_confidence" text,
	"confirmed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shops_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "collection_categories" ADD CONSTRAINT "collection_categories_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collection_categories" ADD CONSTRAINT "collection_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_neighborhood_id_neighborhoods_id_fk" FOREIGN KEY ("neighborhood_id") REFERENCES "public"."neighborhoods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "featured_items" ADD CONSTRAINT "featured_items_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "featured_items" ADD CONSTRAINT "featured_items_photo_id_photos_id_fk" FOREIGN KEY ("photo_id") REFERENCES "public"."photos"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "neighborhoods" ADD CONSTRAINT "neighborhoods_district_id_districts_id_fk" FOREIGN KEY ("district_id") REFERENCES "public"."districts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "photos" ADD CONSTRAINT "photos_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_content" ADD CONSTRAINT "shop_content_shop_id_shops_id_fk" FOREIGN KEY ("shop_id") REFERENCES "public"."shops"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_neighborhood_id_neighborhoods_id_fk" FOREIGN KEY ("neighborhood_id") REFERENCES "public"."neighborhoods"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "featured_items_shop_idx" ON "featured_items" USING btree ("shop_id");--> statement-breakpoint
CREATE INDEX "neighborhoods_district_idx" ON "neighborhoods" USING btree ("district_id");--> statement-breakpoint
CREATE INDEX "neighborhoods_boundary_idx" ON "neighborhoods" USING gist ("boundary");--> statement-breakpoint
CREATE INDEX "photos_shop_idx" ON "photos" USING btree ("shop_id","kind");--> statement-breakpoint
CREATE INDEX "shops_neighborhood_idx" ON "shops" USING btree ("neighborhood_id");--> statement-breakpoint
CREATE INDEX "shops_category_idx" ON "shops" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "shops_street_idx" ON "shops" USING btree ("street","street_number");--> statement-breakpoint
CREATE INDEX "shops_location_idx" ON "shops" USING gist ("location");--> statement-breakpoint
CREATE INDEX "shops_listed_idx" ON "shops" USING btree ("review_status","page_status");