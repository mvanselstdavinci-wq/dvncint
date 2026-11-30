CREATE TYPE "public"."engagement_type" AS ENUM('uitvoerend', 'adviserend');--> statement-breakpoint
CREATE TYPE "public"."export_format" AS ENUM('docx', 'pdf', 'pptx');--> statement-breakpoint
CREATE TYPE "public"."job_level" AS ENUM('Junior Consultant', 'Senior Consultant', 'Managing Consultant', 'Principal Consultant', 'Director', 'Extern');--> statement-breakpoint
CREATE TYPE "public"."team" AS ENUM('ECH', 'Hypotheken', 'KNB Beheer', 'KNB Projecten', 'Discovery');--> statement-breakpoint
CREATE TYPE "public"."training_type" AS ENUM('certificering', 'cursus');--> statement-breakpoint
CREATE TABLE "assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"role" text NOT NULL,
	"start_date" date NOT NULL,
	"end_date" date,
	"hours_per_week" numeric(4, 1),
	"engagement_type" "engagement_type" NOT NULL,
	"activities" text NOT NULL,
	"result" text,
	"on_cv" boolean DEFAULT true NOT NULL,
	CONSTRAINT "assignment_dates" CHECK ("assignment"."end_date" is null or "assignment"."end_date" >= "assignment"."start_date"),
	CONSTRAINT "assignment_hours" CHECK ("assignment"."hours_per_week" >= 0)
);
--> statement-breakpoint
CREATE TABLE "assignment_skill" (
	"assignment_id" uuid NOT NULL,
	"skill_id" text NOT NULL,
	CONSTRAINT "assignment_skill_assignment_id_skill_id_pk" PRIMARY KEY("assignment_id","skill_id")
);
--> statement-breakpoint
CREATE TABLE "competency_score" (
	"employee_id" uuid NOT NULL,
	"competency_id" text NOT NULL,
	"score" smallint NOT NULL,
	"assessed_by" text,
	"assessed_on" date,
	CONSTRAINT "competency_score_employee_id_competency_id_pk" PRIMARY KEY("employee_id","competency_id"),
	CONSTRAINT "competency_score_range" CHECK ("competency_score"."score" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "cv_export" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid,
	"format" "export_format" NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "domain_knowledge" (
	"employee_id" uuid NOT NULL,
	"domain_id" text NOT NULL,
	"level" smallint NOT NULL,
	"note" text,
	CONSTRAINT "domain_knowledge_employee_id_domain_id_pk" PRIMARY KEY("employee_id","domain_id"),
	CONSTRAINT "domain_knowledge_range" CHECK ("domain_knowledge"."level" between 1 and 3),
	CONSTRAINT "domain_knowledge_other_note" CHECK ("domain_knowledge"."domain_id" <> 'overig' or "domain_knowledge"."note" is not null)
);
--> statement-breakpoint
CREATE TABLE "education" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"title" text NOT NULL,
	"institution" text NOT NULL,
	"start_date" date,
	"end_date" date,
	"description" text,
	CONSTRAINT "education_dates" CHECK ("education"."end_date" is null or "education"."start_date" is null or "education"."end_date" >= "education"."start_date")
);
--> statement-breakpoint
CREATE TABLE "employee" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"job_level" "job_level" NOT NULL,
	"role_title" text,
	"primary_team" "team" NOT NULL,
	"other_teams" "team"[] DEFAULT '{}' NOT NULL,
	"intro" text,
	"photo_path" text,
	"email" text,
	"phone" text,
	"city" text,
	"birth_date" date,
	"available_hours_per_week" numeric(4, 1) NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "employee_intro_length" CHECK (char_length("employee"."intro") <= 600),
	CONSTRAINT "employee_available_hours_range" CHECK ("employee"."available_hours_per_week" between 0 and 60)
);
--> statement-breakpoint
CREATE TABLE "project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"client" text NOT NULL,
	"show_client_name" boolean DEFAULT false NOT NULL,
	"anonymous_description" text,
	"domain_id" text,
	"domain_note" text,
	"description" text,
	CONSTRAINT "project_anonymous_description" CHECK ("project"."show_client_name" or "project"."anonymous_description" is not null),
	CONSTRAINT "project_other_domain_note" CHECK ("project"."domain_id" is distinct from 'overig' or "project"."domain_note" is not null)
);
--> statement-breakpoint
CREATE TABLE "skill_level" (
	"employee_id" uuid NOT NULL,
	"skill_id" text NOT NULL,
	"level" smallint NOT NULL,
	"specializations" text[] DEFAULT '{}' NOT NULL,
	"validated_by" text,
	"validated_on" date,
	CONSTRAINT "skill_level_employee_id_skill_id_pk" PRIMARY KEY("employee_id","skill_id"),
	CONSTRAINT "skill_level_range" CHECK ("skill_level"."level" between 1 and 4)
);
--> statement-breakpoint
CREATE TABLE "software_skill" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "software_skill_employee_name" UNIQUE("employee_id","name")
);
--> statement-breakpoint
CREATE TABLE "taxonomy_competency" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taxonomy_domain" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taxonomy_skill" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "training" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"title" text NOT NULL,
	"year" smallint NOT NULL,
	"type" "training_type",
	CONSTRAINT "training_year_range" CHECK ("training"."year" between 1950 and 2100)
);
--> statement-breakpoint
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment" ADD CONSTRAINT "assignment_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_skill" ADD CONSTRAINT "assignment_skill_assignment_id_assignment_id_fk" FOREIGN KEY ("assignment_id") REFERENCES "public"."assignment"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "assignment_skill" ADD CONSTRAINT "assignment_skill_skill_id_taxonomy_skill_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."taxonomy_skill"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_score" ADD CONSTRAINT "competency_score_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "competency_score" ADD CONSTRAINT "competency_score_competency_id_taxonomy_competency_id_fk" FOREIGN KEY ("competency_id") REFERENCES "public"."taxonomy_competency"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cv_export" ADD CONSTRAINT "cv_export_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_knowledge" ADD CONSTRAINT "domain_knowledge_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "domain_knowledge" ADD CONSTRAINT "domain_knowledge_domain_id_taxonomy_domain_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."taxonomy_domain"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "education" ADD CONSTRAINT "education_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "project" ADD CONSTRAINT "project_domain_id_taxonomy_domain_id_fk" FOREIGN KEY ("domain_id") REFERENCES "public"."taxonomy_domain"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_level" ADD CONSTRAINT "skill_level_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_level" ADD CONSTRAINT "skill_level_skill_id_taxonomy_skill_id_fk" FOREIGN KEY ("skill_id") REFERENCES "public"."taxonomy_skill"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "software_skill" ADD CONSTRAINT "software_skill_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "training" ADD CONSTRAINT "training_employee_id_employee_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."employee"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assignment_employee_end_idx" ON "assignment" USING btree ("employee_id","end_date");--> statement-breakpoint
CREATE INDEX "assignment_project_idx" ON "assignment" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "cv_export_employee_idx" ON "cv_export" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "domain_knowledge_domain_level_idx" ON "domain_knowledge" USING btree ("domain_id","level");--> statement-breakpoint
CREATE INDEX "education_employee_idx" ON "education" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "employee_primary_team_idx" ON "employee" USING btree ("primary_team");--> statement-breakpoint
CREATE INDEX "employee_job_level_idx" ON "employee" USING btree ("job_level");--> statement-breakpoint
CREATE INDEX "employee_other_teams_idx" ON "employee" USING gin ("other_teams");--> statement-breakpoint
CREATE INDEX "skill_level_skill_level_idx" ON "skill_level" USING btree ("skill_id","level");--> statement-breakpoint
CREATE INDEX "training_employee_idx" ON "training" USING btree ("employee_id");--> statement-breakpoint
CREATE VIEW "public"."employee_availability" AS (select "employee"."id" as "employee_id", "employee"."available_hours_per_week"::float8 as "available_hours", coalesce(sum("assignment"."hours_per_week"), 0)::float8 as "occupied_hours", ("employee"."available_hours_per_week" - coalesce(sum("assignment"."hours_per_week"), 0))::float8 as "free_hours" from "employee" left join "assignment" on ("assignment"."employee_id" = "employee"."id" and "assignment"."start_date" <= current_date and ("assignment"."end_date" is null or "assignment"."end_date" >= current_date)) group by "employee"."id");