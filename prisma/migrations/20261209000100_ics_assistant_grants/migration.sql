-- Runtime access for the ICS assistant history tables.
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lms_web_runtime_v1') THEN
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."AssistantConversation" TO lms_web_runtime_v1;
        GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public."AssistantMessage" TO lms_web_runtime_v1;
    END IF;
END $$;
