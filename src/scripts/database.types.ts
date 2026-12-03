
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "daily_checkins": {
                  Row: {
                    "closed_at": string | null,"day": string,"energy": number | null,"exercise_sessions": number,"last_meal_time": string | null,"no_spend": boolean,"note": string | null,"updated_at": string,"user_id": string,"wake_time": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"day": string,"energy"?: number | null,"exercise_sessions"?: number,"last_meal_time"?: string | null,"no_spend"?: boolean,"note"?: string | null,"updated_at"?: string,"user_id"?: string,"wake_time"?: string | null
                  }
                  Update: {
                    "closed_at"?: string | null,"day"?: string,"energy"?: number | null,"exercise_sessions"?: number,"last_meal_time"?: string | null,"no_spend"?: boolean,"note"?: string | null,"updated_at"?: string,"user_id"?: string,"wake_time"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"deep_work_sessions": {
                  Row: {
                    "branch": string,"created_at": string,"day": string,"ended_at": string | null,"id": string,"minutes": number | null,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch": string,"created_at"?: string,"day": string,"ended_at"?: string | null,"id"?: string,"minutes"?: number | null,"started_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "branch"?: string,"created_at"?: string,"day"?: string,"ended_at"?: string | null,"id"?: string,"minutes"?: number | null,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"game_free_logs": {
                  Row: {
                    "branch": string,"created_at": string,"day": string,"id": string,"size": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch": string,"created_at"?: string,"day": string,"id"?: string,"size": string,"title": string,"user_id"?: string
                  }
                  Update: {
                    "branch"?: string,"created_at"?: string,"day"?: string,"id"?: string,"size"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"life_days_off": {
                  Row: {
                    "created_at": string,"day": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"day": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"day"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"life_notes": {
                  Row: {
                    "created_at": string,"done_at": string | null,"ends_on": string | null,"id": string,"kind": string,"starts_on": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done_at"?: string | null,"ends_on"?: string | null,"id"?: string,"kind": string,"starts_on"?: string | null,"title": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"done_at"?: string | null,"ends_on"?: string | null,"id"?: string,"kind"?: string,"starts_on"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"life_seasons": {
                  Row: {
                    "created_at": string,"first_week_on": string,"id": string,"name": string,"number": number,"starts_on": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"first_week_on": string,"id"?: string,"name": string,"number": number,"starts_on": string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"first_week_on"?: string,"id"?: string,"name"?: string,"number"?: number,"starts_on"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"life_targets": {
                  Row: {
                    "branch": string,"created_at": string,"id": string,"kind": string,"season_count": number,"season_goal": number | null,"season_id": string,"sort": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch": string,"created_at"?: string,"id"?: string,"kind": string,"season_count": number,"season_goal"?: number | null,"season_id": string,"sort"?: number,"user_id"?: string
                  }
                  Update: {
                    "branch"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"season_count"?: number,"season_goal"?: number | null,"season_id"?: string,"sort"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "life_targets_user_id_season_id_fkey"
      columns: ["user_id","season_id"]
isOneToOne: false
      referencedRelation: "life_seasons"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"life_week_goals": {
                  Row: {
                    "count": number,"goal": number | null,"target_id": string,"updated_at": string,"user_id": string,"week_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count": number,"goal"?: number | null,"target_id": string,"updated_at"?: string,"user_id"?: string,"week_start": string
                  }
                  Update: {
                    "count"?: number,"goal"?: number | null,"target_id"?: string,"updated_at"?: string,"user_id"?: string,"week_start"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "life_week_goals_user_id_target_id_fkey"
      columns: ["user_id","target_id"]
isOneToOne: false
      referencedRelation: "life_targets"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"life_week_reviews": {
                  Row: {
                    "finished_at": string | null,"focus": string | null,"got_in_way": string | null,"updated_at": string,"user_id": string,"week_start": string,"went_well": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "finished_at"?: string | null,"focus"?: string | null,"got_in_way"?: string | null,"updated_at"?: string,"user_id"?: string,"week_start": string,"went_well"?: string | null
                  }
                  Update: {
                    "finished_at"?: string | null,"focus"?: string | null,"got_in_way"?: string | null,"updated_at"?: string,"user_id"?: string,"week_start"?: string,"went_well"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"money_accounts": {
                  Row: {
                    "archived": boolean,"created_at": string,"id": string,"name": string,"sort": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"name": string,"sort"?: number,"user_id"?: string
                  }
                  Update: {
                    "archived"?: boolean,"created_at"?: string,"id"?: string,"name"?: string,"sort"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"money_transactions": {
                  Row: {
                    "account_id": string,"amount": number,"category": string | null,"created_at": string,"day": string,"id": string,"kind": string,"note": string | null,"to_account_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"amount": number,"category"?: string | null,"created_at"?: string,"day": string,"id"?: string,"kind": string,"note"?: string | null,"to_account_id"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "account_id"?: string,"amount"?: number,"category"?: string | null,"created_at"?: string,"day"?: string,"id"?: string,"kind"?: string,"note"?: string | null,"to_account_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "money_transactions_user_id_account_id_fkey"
      columns: ["user_id","account_id"]
isOneToOne: false
      referencedRelation: "money_accounts"
      referencedColumns: ["user_id","id"]
    },{
      foreignKeyName: "money_transactions_user_id_to_account_id_fkey"
      columns: ["user_id","to_account_id"]
isOneToOne: false
      referencedRelation: "money_accounts"
      referencedColumns: ["user_id","id"]
    }
                  ]
                },"private_access_allowlist": {
                  Row: {
                    "created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"private_notes": {
                  Row: {
                    "content": string,"created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "is_private_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
