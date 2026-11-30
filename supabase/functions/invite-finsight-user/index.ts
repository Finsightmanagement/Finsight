import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: corsHeaders,
    });
  }

  try {
    // ------------------------------------------------------
    // 1. Environment
    // ------------------------------------------------------

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

    if (!supabaseUrl || !serviceKey) {
      throw new Error("Server configuration is incomplete.");
    }

    // ------------------------------------------------------
    // 2. Require authenticated caller
    // ------------------------------------------------------

    const authHeader = req.headers.get("Authorization");

    if (!authHeader) {
      return new Response(
        JSON.stringify({
          error: "Authentication required.",
        }),
        {
          status: 401,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const userClient = createClient(
      supabaseUrl,
      Deno.env.get("SUPABASE_ANON_KEY") ?? "",
      {
        global: {
          headers: {
            Authorization: authHeader,
          },
        },
      },
    );

    const {
      data: { user: caller },
      error: callerError,
    } = await userClient.auth.getUser();

    if (callerError || !caller) {
      return new Response(
        JSON.stringify({
          error: "Invalid authenticated session.",
        }),
        {
          status: 401,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    // ------------------------------------------------------
    // 3. Read request
    // ------------------------------------------------------

    const body = await req.json();

    const email = String(body.email || "")
      .trim()
      .toLowerCase();

    const fullName = String(body.full_name || "").trim();

    const companyId = String(body.company_id || "").trim();

    const role = String(body.role || "")
      .trim()
      .toLowerCase();

    const allowedRoles = [
      "owner",
      "admin",
      "accountant",
      "manager",
      "viewer",
      "clerk",
    ];

    if (!email || !companyId || !role) {
      return new Response(
        JSON.stringify({
          error: "Email, company and role are required.",
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    if (!allowedRoles.includes(role)) {
      return new Response(
        JSON.stringify({
          error: "Invalid FinSight role.",
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    // ------------------------------------------------------
    // 4. Admin client
    //
    // This client may bypass RLS.
    // Therefore authorization MUST be checked BEFORE
    // performing any privileged operation.
    // ------------------------------------------------------

    const admin = createClient(
      supabaseUrl,
      serviceKey,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      },
    );

    // ------------------------------------------------------
    // 5. Verify caller is active Owner/Admin of company
    // ------------------------------------------------------

    const { data: callerMembership, error: membershipError } =
      await admin
        .from("company_memberships")
        .select("id, role, is_active")
        .eq("company_id", companyId)
        .eq("user_id", caller.id)
        .eq("is_active", true)
        .maybeSingle();

    if (membershipError) {
      throw membershipError;
    }

    if (
      !callerMembership ||
      !["owner", "admin"].includes(callerMembership.role)
    ) {
      return new Response(
        JSON.stringify({
          error:
            "Only an Owner or Admin of this company can invite users.",
        }),
        {
          status: 403,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    // ------------------------------------------------------
    // 6. Role escalation rule
    //
    // Admin may not create another Owner.
    // Only an Owner may assign Owner.
    // ------------------------------------------------------

    if (
      role === "owner" &&
      callerMembership.role !== "owner"
    ) {
      return new Response(
        JSON.stringify({
          error: "Only an Owner can assign the Owner role.",
        }),
        {
          status: 403,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    // ------------------------------------------------------
    // 7. Make sure company exists
    // ------------------------------------------------------

    const { data: company, error: companyError } =
      await admin
        .from("companies")
        .select("id, name")
        .eq("id", companyId)
        .maybeSingle();

    if (companyError) {
      throw companyError;
    }

    if (!company) {
      return new Response(
        JSON.stringify({
          error: "Company does not exist.",
        }),
        {
          status: 404,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    // ------------------------------------------------------
    // 8. Send Supabase invitation
    // ------------------------------------------------------

    const { data: inviteData, error: inviteError } =
      await admin.auth.admin.inviteUserByEmail(
        email,
        {
          data: {
            full_name: fullName,
            finsight_company_id: companyId,
            finsight_role: role,
          },
        },
      );

    if (inviteError) {
      return new Response(
        JSON.stringify({
          error: inviteError.message,
        }),
        {
          status: 400,
          headers: {
            ...corsHeaders,
            "Content-Type": "application/json",
          },
        },
      );
    }

    const invitedUser = inviteData.user;

    if (!invitedUser) {
      throw new Error(
        "Supabase invitation did not return a user.",
      );
    }

    // ------------------------------------------------------
    // 9. Create/update profile
    // ------------------------------------------------------

    const { error: profileError } =
      await admin
        .from("profiles")
        .upsert(
          {
            id: invitedUser.id,
            full_name:
              fullName ||
              email.split("@")[0],
            company_id: companyId,
            role: role,
          },
          {
            onConflict: "id",
          },
        );

    if (profileError) {
      throw profileError;
    }

    // ------------------------------------------------------
    // 10. Create company membership
    // ------------------------------------------------------

    const { error: membershipInsertError } =
      await admin
        .from("company_memberships")
        .upsert(
          {
            user_id: invitedUser.id,
            company_id: companyId,
            role: role,
            is_active: true,
            created_by: caller.id,
          },
          {
            onConflict: "user_id,company_id",
          },
        );

    if (membershipInsertError) {
      throw membershipInsertError;
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "FinSight invitation sent.",
        user_id: invitedUser.id,
        email,
        company: company.name,
        role,
      }),
      {
        status: 200,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  } catch (error) {
    console.error(error);

    return new Response(
      JSON.stringify({
        error:
          error instanceof Error
            ? error.message
            : "Unexpected server error.",
      }),
      {
        status: 500,
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      },
    );
  }
});