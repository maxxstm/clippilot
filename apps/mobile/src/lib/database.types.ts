export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      agent_runs: {
        Row: {
          action: string;
          api_key_id: string | null;
          created_at: string;
          id: string;
          payload: Json | null;
          result: Json | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          api_key_id?: string | null;
          created_at?: string;
          id?: string;
          payload?: Json | null;
          result?: Json | null;
          user_id: string;
        };
        Update: {
          action?: string;
          api_key_id?: string | null;
          created_at?: string;
          id?: string;
          payload?: Json | null;
          result?: Json | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'agent_runs_api_key_id_user_id_fkey';
            columns: ['api_key_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'api_keys';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      ai_usage: {
        Row: {
          count: number;
          day: string;
          kind: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          day?: string;
          kind: string;
          user_id: string;
        };
        Update: {
          count?: number;
          day?: string;
          kind?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      api_keys: {
        Row: {
          created_at: string;
          id: string;
          key_hash: string;
          key_prefix: string;
          last_used_at: string | null;
          name: string;
          revoked_at: string | null;
          scopes: string[];
          user_id: string;
          window_calls: number;
          window_started_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          key_hash: string;
          key_prefix: string;
          last_used_at?: string | null;
          name: string;
          revoked_at?: string | null;
          scopes?: string[];
          user_id: string;
          window_calls?: number;
          window_started_at?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          key_hash?: string;
          key_prefix?: string;
          last_used_at?: string | null;
          name?: string;
          revoked_at?: string | null;
          scopes?: string[];
          user_id?: string;
          window_calls?: number;
          window_started_at?: string | null;
        };
        Relationships: [];
      };
      app_admins: {
        Row: {
          created_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      app_secrets: {
        Row: {
          hint: string;
          name: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          hint: string;
          name: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          hint?: string;
          name?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      billing_settings: {
        Row: {
          coin_prices: NonNullable<Json>;
          id: boolean;
          limits_enforced: boolean;
          live_allowed: boolean;
          managed_payments: boolean;
          sales_open: boolean;
          trial_budget_cents: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          coin_prices?: NonNullable<Json>;
          id?: boolean;
          limits_enforced?: boolean;
          live_allowed?: boolean;
          managed_payments?: boolean;
          sales_open?: boolean;
          trial_budget_cents?: number;
          updated_at?: string;
        };
        Update: {
          coin_prices?: NonNullable<Json>;
          id?: boolean;
          limits_enforced?: boolean;
          live_allowed?: boolean;
          managed_payments?: boolean;
          sales_open?: boolean;
          trial_budget_cents?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      brand_accounts: {
        Row: {
          brand_id: string;
          created_at: string;
          handle: string;
          id: string;
          platform: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          created_at?: string;
          handle: string;
          id?: string;
          platform: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          handle?: string;
          id?: string;
          platform?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'brand_accounts_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      brand_formats: {
        Row: {
          active: boolean;
          brand_id: string;
          created_at: string;
          id: string;
          intro: string;
          name: string;
          next_part: number;
          parts: number;
          style: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          brand_id: string;
          created_at?: string;
          id?: string;
          intro?: string;
          name: string;
          next_part?: number;
          parts?: number;
          style?: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          active?: boolean;
          brand_id?: string;
          created_at?: string;
          id?: string;
          intro?: string;
          name?: string;
          next_part?: number;
          parts?: number;
          style?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'brand_formats_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      brands: {
        Row: {
          audience_age_max: number | null;
          audience_age_min: number | null;
          audience_description: string;
          audience_groups: string[];
          audience_interests: string[];
          audience_pain_points: string[];
          audience_region: string | null;
          avatar: string | null;
          camera_style: string | null;
          content_pillars: string[];
          created_at: string;
          extra_notes: string;
          goal: string | null;
          icon: string | null;
          id: string;
          is_demo: boolean;
          language: string;
          name: string;
          niche: string;
          platforms: string[];
          posting_frequency_per_week: number;
          style_notes: string | null;
          tone: string | null;
          trend_tags: string[];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          audience_age_max?: number | null;
          audience_age_min?: number | null;
          audience_description?: string;
          audience_groups?: string[];
          audience_interests?: string[];
          audience_pain_points?: string[];
          audience_region?: string | null;
          avatar?: string | null;
          camera_style?: string | null;
          content_pillars?: string[];
          created_at?: string;
          extra_notes?: string;
          goal?: string | null;
          icon?: string | null;
          id?: string;
          is_demo?: boolean;
          language?: string;
          name: string;
          niche: string;
          platforms?: string[];
          posting_frequency_per_week?: number;
          style_notes?: string | null;
          tone?: string | null;
          trend_tags?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          audience_age_max?: number | null;
          audience_age_min?: number | null;
          audience_description?: string;
          audience_groups?: string[];
          audience_interests?: string[];
          audience_pain_points?: string[];
          audience_region?: string | null;
          avatar?: string | null;
          camera_style?: string | null;
          content_pillars?: string[];
          created_at?: string;
          extra_notes?: string;
          goal?: string | null;
          icon?: string | null;
          id?: string;
          is_demo?: boolean;
          language?: string;
          name?: string;
          niche?: string;
          platforms?: string[];
          posting_frequency_per_week?: number;
          style_notes?: string | null;
          tone?: string | null;
          trend_tags?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      campaign_entries: {
        Row: {
          paid: number | null;
          post_id: string;
          submitted_at: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          paid?: number | null;
          post_id: string;
          submitted_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          paid?: number | null;
          post_id?: string;
          submitted_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaign_entries_post_id_user_id_fkey';
            columns: ['post_id', 'user_id'];
            isOneToOne: true;
            referencedRelation: 'posts';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      campaigns: {
        Row: {
          archived_at: string | null;
          brand_id: string;
          brief: string;
          created_at: string;
          currency: string;
          ends_on: string | null;
          id: string;
          max_per_video: number | null;
          name: string;
          per_thousand: number | null;
          per_video: number | null;
          program: string;
          tags: string;
          updated_at: string;
          url: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          archived_at?: string | null;
          brand_id: string;
          brief?: string;
          created_at?: string;
          currency?: string;
          ends_on?: string | null;
          id?: string;
          max_per_video?: number | null;
          name: string;
          per_thousand?: number | null;
          per_video?: number | null;
          program: string;
          tags?: string;
          updated_at?: string;
          url?: string | null;
          user_id: string;
        };
        Update: {
          archived_at?: string | null;
          brand_id?: string;
          brief?: string;
          created_at?: string;
          currency?: string;
          ends_on?: string | null;
          id?: string;
          max_per_video?: number | null;
          name?: string;
          per_thousand?: number | null;
          per_video?: number | null;
          program?: string;
          tags?: string;
          updated_at?: string;
          url?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'campaigns_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      coin_ledger: {
        Row: {
          created_at: string;
          delta: number;
          id: number;
          reason: string;
          ref: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delta: number;
          id?: never;
          reason: string;
          ref: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          delta?: number;
          id?: never;
          reason?: string;
          ref?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      content_plan: {
        Row: {
          brand_id: string;
          created_at: string;
          done_at: string | null;
          id: string;
          idea_id: string | null;
          note: string;
          planned_on: string | null;
          planned_time: string | null;
          reel_creator: string | null;
          reel_url: string | null;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          idea_id?: string | null;
          note?: string;
          planned_on?: string | null;
          planned_time?: string | null;
          reel_creator?: string | null;
          reel_url?: string | null;
          title: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          done_at?: string | null;
          id?: string;
          idea_id?: string | null;
          note?: string;
          planned_on?: string | null;
          planned_time?: string | null;
          reel_creator?: string | null;
          reel_url?: string | null;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'content_plan_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'content_plan_idea_id_user_id_fkey';
            columns: ['idea_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'daily_ideas';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      content_reports: {
        Row: {
          created_at: string;
          handled_at: string | null;
          id: string;
          kind: string;
          note: string;
          reason: string;
          ref: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          kind: string;
          note?: string;
          reason: string;
          ref: string;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          handled_at?: string | null;
          id?: string;
          kind?: string;
          note?: string;
          reason?: string;
          ref?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      contract_notices: {
        Row: {
          contract_id: string | null;
          contract_ref: string;
          created_at: string;
          email: string;
          emailed_at: string | null;
          handled_at: string | null;
          id: string;
          kind: string;
          name: string;
          reason: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          contract_id?: string | null;
          contract_ref: string;
          created_at?: string;
          email: string;
          emailed_at?: string | null;
          handled_at?: string | null;
          id?: string;
          kind: string;
          name: string;
          reason?: string | null;
          user_id?: string | null;
        };
        Update: {
          contract_id?: string | null;
          contract_ref?: string;
          created_at?: string;
          email?: string;
          emailed_at?: string | null;
          handled_at?: string | null;
          id?: string;
          kind?: string;
          name?: string;
          reason?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'contract_notices_contract_id_fkey';
            columns: ['contract_id'];
            isOneToOne: false;
            referencedRelation: 'contracts';
            referencedColumns: ['id'];
          },
        ];
      };
      contracts: {
        Row: {
          amount_cents: number;
          billing: string | null;
          cancel_at_period_end: boolean;
          coins: number | null;
          created_at: string;
          current_period_end: string | null;
          id: string;
          kind: string;
          livemode: boolean;
          paid_at: string | null;
          plan: string | null;
          status: string;
          stripe_customer_id: string | null;
          stripe_payment_intent_id: string | null;
          stripe_session_id: string | null;
          stripe_subscription_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          billing?: string | null;
          cancel_at_period_end?: boolean;
          coins?: number | null;
          created_at?: string;
          current_period_end?: string | null;
          id?: string;
          kind: string;
          livemode?: boolean;
          paid_at?: string | null;
          plan?: string | null;
          status?: string;
          stripe_customer_id?: string | null;
          stripe_payment_intent_id?: string | null;
          stripe_session_id?: string | null;
          stripe_subscription_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount_cents?: number;
          billing?: string | null;
          cancel_at_period_end?: boolean;
          coins?: number | null;
          created_at?: string;
          current_period_end?: string | null;
          id?: string;
          kind?: string;
          livemode?: boolean;
          paid_at?: string | null;
          plan?: string | null;
          status?: string;
          stripe_customer_id?: string | null;
          stripe_payment_intent_id?: string | null;
          stripe_session_id?: string | null;
          stripe_subscription_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_ideas: {
        Row: {
          best_time: string | null;
          brand_id: string | null;
          campaign_id: string | null;
          caption: string;
          cover_credit: string | null;
          cover_image_url: string | null;
          cover_video_url: string | null;
          created_at: string;
          environment: string;
          format_id: string | null;
          format_part: number | null;
          generator: string;
          hashtags: string[];
          hook: string;
          id: string;
          idea_date: string;
          platforms: string[];
          position: number | null;
          prompt: string | null;
          script: string;
          shot_list: NonNullable<Json>;
          source: string;
          status: string;
          title: string;
          updated_at: string;
          user_id: string;
          visual_query: string | null;
        };
        ComputedFields: never;
        Insert: {
          best_time?: string | null;
          brand_id?: string | null;
          campaign_id?: string | null;
          caption?: string;
          cover_credit?: string | null;
          cover_image_url?: string | null;
          cover_video_url?: string | null;
          created_at?: string;
          environment?: string;
          format_id?: string | null;
          format_part?: number | null;
          generator?: string;
          hashtags?: string[];
          hook?: string;
          id?: string;
          idea_date: string;
          platforms?: string[];
          position?: number | null;
          prompt?: string | null;
          script?: string;
          shot_list?: NonNullable<Json>;
          source?: string;
          status?: string;
          title: string;
          updated_at?: string;
          user_id: string;
          visual_query?: string | null;
        };
        Update: {
          best_time?: string | null;
          brand_id?: string | null;
          campaign_id?: string | null;
          caption?: string;
          cover_credit?: string | null;
          cover_image_url?: string | null;
          cover_video_url?: string | null;
          created_at?: string;
          environment?: string;
          format_id?: string | null;
          format_part?: number | null;
          generator?: string;
          hashtags?: string[];
          hook?: string;
          id?: string;
          idea_date?: string;
          platforms?: string[];
          position?: number | null;
          prompt?: string | null;
          script?: string;
          shot_list?: NonNullable<Json>;
          source?: string;
          status?: string;
          title?: string;
          updated_at?: string;
          user_id?: string;
          visual_query?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'daily_ideas_campaign_fk';
            columns: ['campaign_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'daily_ideas_brand_fk';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'daily_ideas_format_id_fkey';
            columns: ['format_id'];
            isOneToOne: false;
            referencedRelation: 'brand_formats';
            referencedColumns: ['id'];
          },
        ];
      };
      episode_variants: {
        Row: {
          attempts: number;
          audio_path: string | null;
          episode_id: string;
          error: string | null;
          id: string;
          language: string;
          project_id: string | null;
          render_job_id: string | null;
          report: Json | null;
          status: string;
          take: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          audio_path?: string | null;
          episode_id: string;
          error?: string | null;
          id?: string;
          language: string;
          project_id?: string | null;
          render_job_id?: string | null;
          report?: Json | null;
          status?: string;
          take?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          audio_path?: string | null;
          episode_id?: string;
          error?: string | null;
          id?: string;
          language?: string;
          project_id?: string | null;
          render_job_id?: string | null;
          report?: Json | null;
          status?: string;
          take?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'episode_variants_episode_id_user_id_fkey';
            columns: ['episode_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'episodes';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'episode_variants_project_id_user_id_fkey';
            columns: ['project_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'episode_variants_render_job_id_fkey';
            columns: ['render_job_id'];
            isOneToOne: false;
            referencedRelation: 'render_jobs';
            referencedColumns: ['id'];
          },
        ];
      };
      episodes: {
        Row: {
          approved_at: string | null;
          created_at: string;
          direction: NonNullable<Json>;
          error: string | null;
          id: string;
          number: number;
          scheduled_at: string | null;
          script: NonNullable<Json>;
          series_id: string;
          status: string;
          title: string;
          topic_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          created_at?: string;
          direction: NonNullable<Json>;
          error?: string | null;
          id?: string;
          number: number;
          scheduled_at?: string | null;
          script: NonNullable<Json>;
          series_id: string;
          status?: string;
          title: string;
          topic_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          approved_at?: string | null;
          created_at?: string;
          direction?: NonNullable<Json>;
          error?: string | null;
          id?: string;
          number?: number;
          scheduled_at?: string | null;
          script?: NonNullable<Json>;
          series_id?: string;
          status?: string;
          title?: string;
          topic_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'episodes_series_id_user_id_fkey';
            columns: ['series_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'series';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'episodes_topic_id_user_id_fkey';
            columns: ['topic_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'series_topics';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      format_templates: {
        Row: {
          admin_only: boolean;
          id: string;
          languages: string[];
          samples: NonNullable<Json>;
          version: number;
          voices: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          admin_only?: boolean;
          id: string;
          languages?: string[];
          samples?: NonNullable<Json>;
          version?: number;
          voices?: NonNullable<Json>;
        };
        Update: {
          admin_only?: boolean;
          id?: string;
          languages?: string[];
          samples?: NonNullable<Json>;
          version?: number;
          voices?: NonNullable<Json>;
        };
        Relationships: [];
      };
      idea_references: {
        Row: {
          comment_count: number | null;
          created_at: string;
          creator_handle: string | null;
          id: string;
          idea_id: string;
          is_source: boolean;
          like_count: number | null;
          platform: string;
          share_count: number | null;
          thumbnail_url: string | null;
          title: string | null;
          url: string;
          user_id: string;
          video_url: string | null;
          view_count: number | null;
          why_it_works: string | null;
        };
        ComputedFields: never;
        Insert: {
          comment_count?: number | null;
          created_at?: string;
          creator_handle?: string | null;
          id?: string;
          idea_id: string;
          is_source?: boolean;
          like_count?: number | null;
          platform: string;
          share_count?: number | null;
          thumbnail_url?: string | null;
          title?: string | null;
          url: string;
          user_id: string;
          video_url?: string | null;
          view_count?: number | null;
          why_it_works?: string | null;
        };
        Update: {
          comment_count?: number | null;
          created_at?: string;
          creator_handle?: string | null;
          id?: string;
          idea_id?: string;
          is_source?: boolean;
          like_count?: number | null;
          platform?: string;
          share_count?: number | null;
          thumbnail_url?: string | null;
          title?: string | null;
          url?: string;
          user_id?: string;
          video_url?: string | null;
          view_count?: number | null;
          why_it_works?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'idea_references_idea_id_user_id_fkey';
            columns: ['idea_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'daily_ideas';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      media_assets: {
        Row: {
          created_at: string;
          duration_seconds: number | null;
          id: string;
          kind: string;
          size_bytes: number | null;
          storage_path: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          duration_seconds?: number | null;
          id?: string;
          kind?: string;
          size_bytes?: number | null;
          storage_path: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          duration_seconds?: number | null;
          id?: string;
          kind?: string;
          size_bytes?: number | null;
          storage_path?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notification_log: {
        Row: {
          kind: string;
          ref: string;
          sent_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          kind: string;
          ref: string;
          sent_at?: string;
          user_id: string;
        };
        Update: {
          kind?: string;
          ref?: string;
          sent_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      notification_settings: {
        Row: {
          evening: boolean;
          evening_time: string;
          ideas: boolean;
          language: string;
          morning_time: string;
          plan: boolean;
          posts: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          evening?: boolean;
          evening_time?: string;
          ideas?: boolean;
          language?: string;
          morning_time?: string;
          plan?: boolean;
          posts?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          evening?: boolean;
          evening_time?: string;
          ideas?: boolean;
          language?: string;
          morning_time?: string;
          plan?: boolean;
          posts?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      plan_waitlist: {
        Row: {
          billing: string;
          created_at: string;
          plan: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          billing: string;
          created_at?: string;
          plan: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          billing?: string;
          created_at?: string;
          plan?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      plans: {
        Row: {
          id: string;
          limits: NonNullable<Json>;
          name: string;
          quotas: NonNullable<Json>;
          sort: number;
        };
        ComputedFields: never;
        Insert: {
          id: string;
          limits?: NonNullable<Json>;
          name: string;
          quotas?: NonNullable<Json>;
          sort?: number;
        };
        Update: {
          id?: string;
          limits?: NonNullable<Json>;
          name?: string;
          quotas?: NonNullable<Json>;
          sort?: number;
        };
        Relationships: [];
      };
      posts: {
        Row: {
          agent_id: string | null;
          ai_generated: boolean;
          brand_id: string | null;
          caption: string;
          container_id: string | null;
          created_at: string;
          episode_variant_id: string | null;
          error: string | null;
          external_post_id: string | null;
          hook: string | null;
          id: string;
          method: string;
          permalink: string | null;
          platform: string;
          project_id: string | null;
          published_at: string | null;
          scheduled_at: string | null;
          social_account_id: string | null;
          source: string;
          status: string;
          trial: boolean;
          updated_at: string;
          user_id: string;
          variant: string | null;
          video_path: string | null;
        };
        ComputedFields: never;
        Insert: {
          agent_id?: string | null;
          ai_generated?: boolean;
          brand_id?: string | null;
          caption?: string;
          container_id?: string | null;
          created_at?: string;
          episode_variant_id?: string | null;
          error?: string | null;
          external_post_id?: string | null;
          hook?: string | null;
          id?: string;
          method?: string;
          permalink?: string | null;
          platform: string;
          project_id?: string | null;
          published_at?: string | null;
          scheduled_at?: string | null;
          social_account_id?: string | null;
          source?: string;
          status?: string;
          trial?: boolean;
          updated_at?: string;
          user_id: string;
          variant?: string | null;
          video_path?: string | null;
        };
        Update: {
          agent_id?: string | null;
          ai_generated?: boolean;
          brand_id?: string | null;
          caption?: string;
          container_id?: string | null;
          created_at?: string;
          episode_variant_id?: string | null;
          error?: string | null;
          external_post_id?: string | null;
          hook?: string | null;
          id?: string;
          method?: string;
          permalink?: string | null;
          platform?: string;
          project_id?: string | null;
          published_at?: string | null;
          scheduled_at?: string | null;
          social_account_id?: string | null;
          source?: string;
          status?: string;
          trial?: boolean;
          updated_at?: string;
          user_id?: string;
          variant?: string | null;
          video_path?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'posts_agent_id_user_id_fkey';
            columns: ['agent_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'api_keys';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'posts_brand_fk';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'posts_episode_variant_id_fkey';
            columns: ['episode_variant_id'];
            isOneToOne: false;
            referencedRelation: 'episode_variants';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'posts_project_id_user_id_fkey';
            columns: ['project_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'posts_social_account_fk';
            columns: ['social_account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'social_accounts';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      profiles: {
        Row: {
          active_brand_id: string | null;
          created_at: string;
          demo_return_brand_id: string | null;
          display_name: string | null;
          example_platform: string | null;
          language: string;
          main_account_id: string | null;
          onboarding_completed_at: string | null;
          plan: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          active_brand_id?: string | null;
          created_at?: string;
          demo_return_brand_id?: string | null;
          display_name?: string | null;
          example_platform?: string | null;
          language?: string;
          main_account_id?: string | null;
          onboarding_completed_at?: string | null;
          plan?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          active_brand_id?: string | null;
          created_at?: string;
          demo_return_brand_id?: string | null;
          display_name?: string | null;
          example_platform?: string | null;
          language?: string;
          main_account_id?: string | null;
          onboarding_completed_at?: string | null;
          plan?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'profiles_active_brand_fk';
            columns: ['active_brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'profiles_plan_fkey';
            columns: ['plan'];
            isOneToOne: false;
            referencedRelation: 'plans';
            referencedColumns: ['id'];
          },
        ];
      };
      projects: {
        Row: {
          asset_ids: string[];
          brand_id: string | null;
          campaign_id: string | null;
          caption: string;
          created_at: string;
          id: string;
          idea_id: string | null;
          output_path: string | null;
          rendered_at: string | null;
          status: string;
          timeline_json: NonNullable<Json>;
          title: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_ids?: string[];
          brand_id?: string | null;
          campaign_id?: string | null;
          caption?: string;
          created_at?: string;
          id?: string;
          idea_id?: string | null;
          output_path?: string | null;
          rendered_at?: string | null;
          status?: string;
          timeline_json?: NonNullable<Json>;
          title?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          asset_ids?: string[];
          brand_id?: string | null;
          campaign_id?: string | null;
          caption?: string;
          created_at?: string;
          id?: string;
          idea_id?: string | null;
          output_path?: string | null;
          rendered_at?: string | null;
          status?: string;
          timeline_json?: NonNullable<Json>;
          title?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'projects_campaign_fk';
            columns: ['campaign_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'campaigns';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'projects_brand_fk';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'projects_idea_id_user_id_fkey';
            columns: ['idea_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'daily_ideas';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          auth: string;
          created_at: string;
          endpoint: string;
          id: string;
          p256dh: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          auth: string;
          created_at?: string;
          endpoint: string;
          id?: string;
          p256dh: string;
          user_id: string;
        };
        Update: {
          auth?: string;
          created_at?: string;
          endpoint?: string;
          id?: string;
          p256dh?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      render_jobs: {
        Row: {
          attempts: number;
          created_at: string;
          engine: string;
          error: string | null;
          id: string;
          input: Json | null;
          lease_token: string | null;
          lease_until: string | null;
          not_before: string | null;
          output_path: string | null;
          progress: number;
          project_id: string;
          report: Json | null;
          status: string;
          updated_at: string;
          user_id: string;
          worker: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          created_at?: string;
          engine?: string;
          error?: string | null;
          id?: string;
          input?: Json | null;
          lease_token?: string | null;
          lease_until?: string | null;
          not_before?: string | null;
          output_path?: string | null;
          progress?: number;
          project_id: string;
          report?: Json | null;
          status?: string;
          updated_at?: string;
          user_id: string;
          worker?: string | null;
        };
        Update: {
          attempts?: number;
          created_at?: string;
          engine?: string;
          error?: string | null;
          id?: string;
          input?: Json | null;
          lease_token?: string | null;
          lease_until?: string | null;
          not_before?: string | null;
          output_path?: string | null;
          progress?: number;
          project_id?: string;
          report?: Json | null;
          status?: string;
          updated_at?: string;
          user_id?: string;
          worker?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'render_jobs_project_id_user_id_fkey';
            columns: ['project_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'projects';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      series: {
        Row: {
          active: boolean;
          brand_id: string;
          created_at: string;
          id: string;
          mode: string;
          next_number: number;
          post_time: string;
          stock: number;
          template_id: string;
          timezone: string;
          topics_searched_at: string | null;
          updated_at: string;
          user_id: string;
          weekdays: number[];
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          brand_id: string;
          created_at?: string;
          id?: string;
          mode?: string;
          next_number?: number;
          post_time?: string;
          stock?: number;
          template_id: string;
          timezone?: string;
          topics_searched_at?: string | null;
          updated_at?: string;
          user_id: string;
          weekdays: number[];
        };
        Update: {
          active?: boolean;
          brand_id?: string;
          created_at?: string;
          id?: string;
          mode?: string;
          next_number?: number;
          post_time?: string;
          stock?: number;
          template_id?: string;
          timezone?: string;
          topics_searched_at?: string | null;
          updated_at?: string;
          user_id?: string;
          weekdays?: number[];
        };
        Relationships: [
          {
            foreignKeyName: 'series_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'series_template_id_fkey';
            columns: ['template_id'];
            isOneToOne: false;
            referencedRelation: 'format_templates';
            referencedColumns: ['id'];
          },
        ];
      };
      series_accounts: {
        Row: {
          channel_id: string;
          platform: string;
          social_account_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          channel_id: string;
          platform: string;
          social_account_id: string;
          user_id: string;
        };
        Update: {
          channel_id?: string;
          platform?: string;
          social_account_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'series_accounts_channel_id_user_id_fkey';
            columns: ['channel_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'series_channels';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'series_accounts_social_account_id_user_id_fkey';
            columns: ['social_account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'social_accounts';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      series_channels: {
        Row: {
          id: string;
          language: string;
          series_id: string;
          user_id: string;
          voice_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          language: string;
          series_id: string;
          user_id: string;
          voice_id: string;
        };
        Update: {
          id?: string;
          language?: string;
          series_id?: string;
          user_id?: string;
          voice_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'series_channels_series_id_user_id_fkey';
            columns: ['series_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'series';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      series_topics: {
        Row: {
          attempts: number;
          brief: NonNullable<Json>;
          checked_at: string | null;
          claimed_at: string | null;
          created_at: string;
          error: string | null;
          facts: NonNullable<Json>;
          id: string;
          series_id: string;
          status: string;
          title: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          brief?: NonNullable<Json>;
          checked_at?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          error?: string | null;
          facts?: NonNullable<Json>;
          id?: string;
          series_id: string;
          status?: string;
          title: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          brief?: NonNullable<Json>;
          checked_at?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          error?: string | null;
          facts?: NonNullable<Json>;
          id?: string;
          series_id?: string;
          status?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'series_topics_series_id_user_id_fkey';
            columns: ['series_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'series';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      social_accounts: {
        Row: {
          brand_id: string | null;
          created_at: string;
          display_name: string | null;
          external_profile_id: string | null;
          id: string;
          insights_error: string | null;
          insights_synced_at: string | null;
          language: string | null;
          platform: string;
          provider: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          brand_id?: string | null;
          created_at?: string;
          display_name?: string | null;
          external_profile_id?: string | null;
          id?: string;
          insights_error?: string | null;
          insights_synced_at?: string | null;
          language?: string | null;
          platform: string;
          provider: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          brand_id?: string | null;
          created_at?: string;
          display_name?: string | null;
          external_profile_id?: string | null;
          id?: string;
          insights_error?: string | null;
          insights_synced_at?: string | null;
          language?: string | null;
          platform?: string;
          provider?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'social_accounts_brand_fk';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      social_tokens: {
        Row: {
          access_token: string;
          expires_at: string | null;
          refresh_token: string | null;
          social_account_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_token: string;
          expires_at?: string | null;
          refresh_token?: string | null;
          social_account_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          access_token?: string;
          expires_at?: string | null;
          refresh_token?: string | null;
          social_account_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'social_tokens_social_account_id_fkey';
            columns: ['social_account_id'];
            isOneToOne: true;
            referencedRelation: 'social_accounts';
            referencedColumns: ['id'];
          },
        ];
      };
      social_video_days: {
        Row: {
          day: string;
          user_id: string;
          video_id: string;
          views: number;
        };
        ComputedFields: never;
        Insert: {
          day: string;
          user_id: string;
          video_id: string;
          views: number;
        };
        Update: {
          day?: string;
          user_id?: string;
          video_id?: string;
          views?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'social_video_days_video_id_user_id_fkey';
            columns: ['video_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'social_videos';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      social_videos: {
        Row: {
          avg_watch_ms: number | null;
          caption: string;
          comments: number | null;
          cover_url: string | null;
          created_at: string;
          external_id: string;
          group_id: string;
          id: string;
          likes: number | null;
          permalink: string | null;
          platform: string;
          post_id: string | null;
          published_at: string;
          reach: number | null;
          saves: number | null;
          shares: number | null;
          skip_rate: number | null;
          social_account_id: string;
          synced_at: string;
          title: string;
          trial: boolean;
          user_id: string;
          views: number | null;
        };
        ComputedFields: never;
        Insert: {
          avg_watch_ms?: number | null;
          caption?: string;
          comments?: number | null;
          cover_url?: string | null;
          created_at?: string;
          external_id: string;
          group_id: string;
          id?: string;
          likes?: number | null;
          permalink?: string | null;
          platform: string;
          post_id?: string | null;
          published_at: string;
          reach?: number | null;
          saves?: number | null;
          shares?: number | null;
          skip_rate: number | null;
          social_account_id: string;
          synced_at?: string;
          title?: string;
          trial: boolean;
          user_id: string;
          views?: number | null;
        };
        Update: {
          avg_watch_ms?: number | null;
          caption?: string;
          comments?: number | null;
          cover_url?: string | null;
          created_at?: string;
          external_id?: string;
          group_id?: string;
          id?: string;
          likes?: number | null;
          permalink?: string | null;
          platform?: string;
          post_id?: string | null;
          published_at?: string;
          reach?: number | null;
          saves?: number | null;
          shares?: number | null;
          skip_rate?: number | null;
          social_account_id?: string;
          synced_at?: string;
          title?: string;
          trial?: boolean;
          user_id?: string;
          views?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'social_videos_post_id_user_id_fkey';
            columns: ['post_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'posts';
            referencedColumns: ['id', 'user_id'];
          },
          {
            foreignKeyName: 'social_videos_social_account_id_user_id_fkey';
            columns: ['social_account_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'social_accounts';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      trend_reels: {
        Row: {
          brand_id: string;
          comment_count: number | null;
          created_at: string;
          creator_handle: string | null;
          duration_seconds: number | null;
          found_on: string;
          hashtags: string[];
          id: string;
          like_count: number | null;
          platform: string;
          posted_at: string | null;
          rank: number;
          share_count: number | null;
          sound: string | null;
          thumbnail_url: string | null;
          title: string | null;
          transcript: string | null;
          url: string;
          user_id: string;
          video_url: string | null;
          view_count: number | null;
        };
        ComputedFields: never;
        Insert: {
          brand_id: string;
          comment_count?: number | null;
          created_at?: string;
          creator_handle?: string | null;
          duration_seconds?: number | null;
          found_on: string;
          hashtags?: string[];
          id?: string;
          like_count?: number | null;
          platform?: string;
          posted_at?: string | null;
          rank: number;
          share_count?: number | null;
          sound?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          transcript?: string | null;
          url: string;
          user_id: string;
          video_url?: string | null;
          view_count?: number | null;
        };
        Update: {
          brand_id?: string;
          comment_count?: number | null;
          created_at?: string;
          creator_handle?: string | null;
          duration_seconds?: number | null;
          found_on?: string;
          hashtags?: string[];
          id?: string;
          like_count?: number | null;
          platform?: string;
          posted_at?: string | null;
          rank?: number;
          share_count?: number | null;
          sound?: string | null;
          thumbnail_url?: string | null;
          title?: string | null;
          transcript?: string | null;
          url?: string;
          user_id?: string;
          video_url?: string | null;
          view_count?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'trend_reels_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      trend_costs_deleted: {
        Row: { cost_usd: number; month: string };
        ComputedFields: never;
        Insert: { cost_usd?: number; month: string };
        Update: { cost_usd?: number; month?: string };
        Relationships: [];
      };
      trend_runs: {
        Row: {
          attempts: number;
          brand_id: string | null;
          cost_usd: number;
          id: string;
          items: number;
          run_date: string;
          status: string;
          tags: string[];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          brand_id?: string | null;
          cost_usd?: number;
          id?: string;
          items?: number;
          run_date: string;
          status?: string;
          tags?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          brand_id?: string | null;
          cost_usd?: number;
          id?: string;
          items?: number;
          run_date?: string;
          status?: string;
          tags?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'trend_runs_brand_id_user_id_fkey';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
      trend_topics: {
        Row: {
          brand_id: string;
          created_at: string;
          creators: Json;
          found_on: string;
          hot: boolean;
          id: string;
          posts: number;
          rank: number;
          reels: Json;
          summary: string;
          title: string;
          user_id: string;
        };
        Insert: {
          brand_id: string;
          created_at?: string;
          creators?: Json;
          found_on: string;
          hot?: boolean;
          id?: string;
          posts?: number;
          rank: number;
          reels?: Json;
          summary?: string;
          title: string;
          user_id: string;
        };
        Update: {
          brand_id?: string;
          created_at?: string;
          creators?: Json;
          found_on?: string;
          hot?: boolean;
          id?: string;
          posts?: number;
          rank?: number;
          reels?: Json;
          summary?: string;
          title?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      usage_events: {
        Row: {
          cost_cents: number;
          created_at: string;
          id: string;
          kind: string;
          ref: string;
          refunded_at: string | null;
          source: string;
          trial: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cost_cents?: number;
          created_at?: string;
          id?: string;
          kind: string;
          ref: string;
          refunded_at?: string | null;
          source: string;
          trial?: boolean;
          user_id: string;
        };
        Update: {
          cost_cents?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          ref?: string;
          refunded_at?: string | null;
          source?: string;
          trial?: boolean;
          user_id?: string;
        };
        Relationships: [];
      };
      viral_references: {
        Row: {
          added_at: string;
          brand_id: string | null;
          creator_handle: string | null;
          id: string;
          niche: string;
          notes: string | null;
          platform: string;
          url: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          added_at?: string;
          brand_id?: string | null;
          creator_handle?: string | null;
          id?: string;
          niche: string;
          notes?: string | null;
          platform: string;
          url: string;
          user_id?: string | null;
        };
        Update: {
          added_at?: string;
          brand_id?: string | null;
          creator_handle?: string | null;
          id?: string;
          niche?: string;
          notes?: string | null;
          platform?: string;
          url?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'viral_references_brand_fk';
            columns: ['brand_id', 'user_id'];
            isOneToOne: false;
            referencedRelation: 'brands';
            referencedColumns: ['id', 'user_id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      advance_series: { Args: Record<PropertyKey, never>; Returns: undefined };
      apply_coin_purchase: {
        Args: { p_contract: string; p_customer: string; p_livemode: boolean; p_payment_intent: string };
        Returns: undefined;
      };
      apply_subscription: {
        Args: {
          p_active: boolean;
          p_amount: number;
          p_billing: string;
          p_cancel: boolean;
          p_contract: string;
          p_customer: string;
          p_livemode: boolean;
          p_period_end: string;
          p_plan: string;
          p_subscription: string;
        };
        Returns: undefined;
      };
      billing_overview: { Args: Record<PropertyKey, never>; Returns: Json };
      claim_due_posts: {
        Args: { p_limit: number };
        Returns: {
          agent_id: string | null;
          ai_generated: boolean;
          brand_id: string | null;
          caption: string;
          container_id: string | null;
          created_at: string;
          episode_variant_id: string | null;
          error: string | null;
          external_post_id: string | null;
          hook: string | null;
          id: string;
          method: string;
          permalink: string | null;
          platform: string;
          project_id: string | null;
          published_at: string | null;
          scheduled_at: string | null;
          social_account_id: string | null;
          source: string;
          status: string;
          trial: boolean;
          updated_at: string;
          user_id: string;
          variant: string | null;
          video_path: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'posts';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_insight_accounts: {
        Args: { p_limit: number; p_min_age_minutes: number; p_user: string };
        Returns: {
          brand_id: string | null;
          created_at: string;
          display_name: string | null;
          external_profile_id: string | null;
          id: string;
          insights_error: string | null;
          insights_synced_at: string | null;
          language: string | null;
          platform: string;
          provider: string;
          status: string;
          updated_at: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: '*';
          to: 'social_accounts';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_notifications: {
        Args: { p_limit: number };
        Returns: {
          data: Json;
          kind: string;
          language: string;
          ref: string;
          user_id: string;
        }[];
      };
      claim_render_job: {
        Args: { p_lease_seconds?: number; p_user: string; p_worker: string };
        Returns: {
          attempts: number;
          created_at: string;
          engine: string;
          error: string | null;
          id: string;
          input: Json | null;
          lease_token: string | null;
          lease_until: string | null;
          not_before: string | null;
          output_path: string | null;
          progress: number;
          project_id: string;
          report: Json | null;
          status: string;
          updated_at: string;
          user_id: string;
          worker: string | null;
        }[];
        SetofOptions: {
          from: '*';
          to: 'render_jobs';
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      claim_series_topic_work: { Args: Record<PropertyKey, never>; Returns: Json };
      claim_series_voice: {
        Args: { p_limit: number };
        Returns: {
          language: string;
          owner_id: string;
          script: Json;
          take: number;
          variant_id: string;
          voices: Json;
        }[];
      };
      claim_trend_run: {
        Args: { p_brand: string; p_date: string; p_month_budget: number; p_reserve: number; p_user: string };
        Returns: string;
      };
      clear_series_files: { Args: { p_variant: string }; Returns: undefined };
      close_contract: { Args: { p_contract: string; p_status: string }; Returns: number };
      coin_balance: { Args: { uid: string }; Returns: number };
      consume_ai_quota: { Args: { max_per_day: number; uid: string; usage_kind: string }; Returns: boolean };
      consume_usage: {
        Args: {
          p_coins?: boolean;
          p_cost_cents?: number;
          p_free_again?: string;
          p_kind: string;
          p_ref: string;
          uid: string;
        };
        Returns: Json;
      };
      create_episode: {
        Args: { p_direction: Json; p_script: Json; p_series: string; p_title: string; p_topic: string };
        Returns: string;
      };
      current_subscription: {
        Args: { uid: string };
        Returns: {
          amount_cents: number;
          billing: string | null;
          cancel_at_period_end: boolean;
          coins: number | null;
          created_at: string;
          current_period_end: string | null;
          id: string;
          kind: string;
          livemode: boolean;
          paid_at: string | null;
          plan: string | null;
          status: string;
          stripe_customer_id: string | null;
          stripe_payment_intent_id: string | null;
          stripe_session_id: string | null;
          stripe_subscription_id: string | null;
          updated_at: string;
          user_id: string;
        };
        SetofOptions: {
          from: '*';
          to: 'contracts';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      decide_episode: { Args: { p_action: string; p_episode: string }; Returns: string };
      decide_topic: { Args: { p_action: string; p_topic: string }; Returns: string };
      delete_app_secret: { Args: { secret_name: string }; Returns: undefined };
      disable_demo: { Args: Record<PropertyKey, never>; Returns: string };
      due_episode_notifications: {
        Args: { p_now?: string };
        Returns: {
          data: Json;
          kind: string;
          ref: string;
          user_id: string;
        }[];
      };
      due_notifications: {
        Args: { p_now?: string };
        Returns: {
          data: Json;
          kind: string;
          language: string;
          ref: string;
          user_id: string;
        }[];
      };
      due_reminders: {
        Args: { p_now?: string };
        Returns: {
          data: Json;
          kind: string;
          language: string;
          ref: string;
          user_id: string;
        }[];
      };
      due_series_notifications: {
        Args: { p_now?: string };
        Returns: {
          data: Json;
          kind: string;
          ref: string;
          user_id: string;
        }[];
      };
      enable_demo: { Args: Record<PropertyKey, never>; Returns: string };
      ensure_push_keys: {
        Args: { p_private: string; p_public: string };
        Returns: {
          private_key: string;
          public_key: string;
        }[];
      };
      expired_series_files: {
        Args: Record<PropertyKey, never>;
        Returns: {
          audio_path: string;
          variant_id: string;
          video_path: string;
        }[];
      };
      fail_render_job: {
        Args: { p_error: string; p_job: string; p_retry: boolean; p_token: string; p_user: string };
        Returns: string;
      };
      fail_series_voice: { Args: { p_error: string; p_variant: string }; Returns: undefined };
      fail_topic_work: { Args: { p_error: string; p_topic: string }; Returns: undefined };
      finish_render_job: {
        Args: { p_job: string; p_path: string; p_report: Json; p_token: string; p_user: string };
        Returns: boolean;
      };
      get_app_secret: { Args: { secret_name: string }; Returns: string };
      idea_retry_due: { Args: { at?: string }; Returns: boolean };
      invoke_daily_ideas: { Args: Record<PropertyKey, never>; Returns: number };
      invoke_due_posts: { Args: Record<PropertyKey, never>; Returns: boolean };
      invoke_idea_retry: { Args: Record<PropertyKey, never>; Returns: boolean };
      invoke_notifications: { Args: Record<PropertyKey, never>; Returns: boolean };
      invoke_series: { Args: Record<PropertyKey, never>; Returns: boolean };
      invoke_sync_insights: { Args: Record<PropertyKey, never>; Returns: boolean };
      invoke_trend_research: { Args: Record<PropertyKey, never>; Returns: number };
      next_series_slot: { Args: { p_after: string; p_series: string }; Returns: string };
      plan_limit: { Args: { limit_key: string; uid: string }; Returns: number };
      propose_topics: { Args: { p_series: string; p_topics: Json }; Returns: number };
      refund_usage: { Args: { p_kind: string; p_ref: string; uid: string }; Returns: boolean };
      has_render_space: { Args: never; Returns: boolean };
      is_own_file: { Args: { path: string }; Returns: boolean };
      save_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_language: string; p_p256dh: string };
        Returns: undefined;
      };
      save_series: {
        Args: {
          p_brand: string;
          p_channels: Json;
          p_mode: string;
          p_template: string;
          p_time: string;
          p_weekdays: number[];
        };
        Returns: string;
      };
      save_series_script: {
        Args: { p_direction: Json; p_script: Json; p_title: string; p_topic: string };
        Returns: string;
      };
      save_series_voice: { Args: { p_audio: string; p_heard: Json; p_variant: string }; Returns: string };
      save_topic_check: { Args: { p_facts: Json; p_topic: string }; Returns: undefined };
      series_stock: { Args: { p_series: string }; Returns: number };
      series_topic_work: {
        Args: Record<PropertyKey, never>;
        Returns: {
          kind: string;
          series_id: string;
          topic_id: string;
        }[];
      };
      set_account_language: { Args: { p_account: string; p_language: string }; Returns: undefined };
      set_app_secret: { Args: { secret_name: string; secret_value: string }; Returns: undefined };
      set_series_active: { Args: { p_active: boolean; p_series: string }; Returns: undefined };
      start_export: { Args: { p_coins?: boolean; p_project: string }; Returns: Json };
      sync_plan: { Args: { uid: string }; Returns: string };
      touch_render_job: {
        Args: { p_job: string; p_lease_seconds?: number; p_progress: number; p_token: string; p_user: string };
        Returns: boolean;
      };
      usage_count: { Args: { p_kind: string; since: string; uid: string }; Returns: number };
      usage_window: { Args: { period: string; uid: string }; Returns: Record<string, unknown> };
      use_api_key: {
        Args: { p_hash: string; p_per_minute?: number; p_scope: string };
        Returns: {
          allowed: boolean;
          key_id: string;
          owner_id: string;
        }[];
      };
      verify_cron_secret: { Args: { candidate: string }; Returns: boolean };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
