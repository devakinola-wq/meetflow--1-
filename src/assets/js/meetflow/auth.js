/* Sign up / sign in with Supabase Auth. Passwords are handled by Supabase, never stored by this app. */
const MeetFlowAuth = {
  user: null,

  // Runs once per page: restores the signed-in person (if any) from the saved session.
  async init() {
    const client = MeetFlowStorage.init();
    const { data } = await client.auth.getSession();
    this.user = data.session ? await this._profileFor(data.session.user) : null;
  },
  async _profileFor(authUser) {
    const { data } = await MeetFlowStorage.client
      .from("profiles")
      .select("name, email")
      .eq("id", authUser.id)
      .maybeSingle();
    const meta = authUser.user_metadata || {};
    return {
      id: authUser.id,
      name: (data && data.name) || meta.name || "",
      email: (data && data.email) || authUser.email,
    };
  },
  currentUser() {
    return this.user;
  },

  validateSignUp(data) {
    const errors = {};
    if (!(data.name || "").trim()) errors.name = "Full name is required.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((data.email || "").trim()))
      errors.email = "Enter a valid email address.";
    if ((data.password || "").length < 6)
      errors.password = "Password must be at least 6 characters.";
    if (data.password !== data.confirm)
      errors.confirm = "Passwords do not match.";
    return errors;
  },

  async register(data) {
    const errors = this.validateSignUp(data);

    if (Object.keys(errors).length) {
      return { ok: false, errors: errors };
    }

    const { data: result, error } = await MeetFlowStorage.client.auth.signUp({
      email: data.email.trim().toLowerCase(),

      password: data.password,

      options: {
        data: {
          name: data.name.trim(),
        },

        emailRedirectTo:
          "https://devakinola-wq.github.io/meetflow--1-/pages/examples/sign-in.html",
      },
    });

    if (error) {
      return /already|registered|exists/i.test(error.message)
        ? {
            ok: false,
            errors: {
              email: "An account with this email already exists.",
            },
          }
        : {
            ok: false,
            errors: {
              general: error.message,
            },
          };
    }

    if (!result.session) {
      return {
        ok: true,
        needsConfirmation: true,
      };
    }

    this.user = await this._profileFor(result.user);

    await MeetFlowStorage.load(this.user.id);

    MeetFlowMeetings.seedSamples();

    await MeetFlowStorage.flush();

    return {
      ok: true,
      user: this.user,
    };
  },

  async login(email, password) {
    const { data, error } =
      await MeetFlowStorage.client.auth.signInWithPassword({
        email: (email || "").trim().toLowerCase(),
        password: password || "",
      });
    if (error)
      return {
        ok: false,
        error: /invalid|credentials/i.test(error.message)
          ? "Incorrect email or password."
          : error.message,
      };
    this.user = await this._profileFor(data.user);
    return { ok: true, user: this.user };
  },

  async logout() {
    await MeetFlowStorage.flush();
    await MeetFlowStorage.client.auth.signOut();
    this.user = null;
    MeetFlowStorage.clear();
  },

  // Only the name can be changed here. Changing the sign-in email needs a confirmation email (not built yet).
  async updateProfile(data) {
    if (!(data.name || "").trim())
      return { ok: false, errors: { name: "Full name is required." } };
    const { error } = await MeetFlowStorage.client
      .from("profiles")
      .update({ name: data.name.trim() })
      .eq("id", this.user.id);
    if (error) return { ok: false, errors: { general: error.message } };
    this.user.name = data.name.trim();
    return { ok: true, user: this.user };
  },

  async changePassword(current, next, confirm) {
    const errors = {};
    if ((next || "").length < 6)
      errors.password = "New password must be at least 6 characters.";
    else if (next !== confirm) errors.confirm = "Passwords do not match.";
    if (!current) errors.current = "Enter your current password.";
    if (Object.keys(errors).length) return { ok: false, errors: errors };
    const check = await MeetFlowStorage.client.auth.signInWithPassword({
      email: this.user.email,
      password: current,
    });
    if (check.error)
      return {
        ok: false,
        errors: { current: "Current password is incorrect." },
      };
    const { error } = await MeetFlowStorage.client.auth.updateUser({
      password: next,
    });
    return error
      ? { ok: false, errors: { password: error.message } }
      : { ok: true };
  },

  async deleteAccount() {
    const { error } = await MeetFlowStorage.client.rpc("delete_my_account");
    if (error) return { ok: false, error: error.message };
    await MeetFlowStorage.client.auth.signOut();
    this.user = null;
    MeetFlowStorage.clear();
    return { ok: true };
  },

  requireLogin(signInUrl) {
    if (this.user) return true;
    window.location.href = signInUrl;
    return false;
  },
};
