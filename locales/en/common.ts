const common = {
  appName: "AI Multi-Chat",
  mvpTagline: "MVP interface",
  sidebar: {
    newChat: "New chat",
    yourChats: "Your chats",
    upgrade: "Upgrade",
    freePlan: "Free plan",
    // user menu items
    upgradePlan: "Upgrade plan",
    settings: "Settings",
    language: "Language",
    logout: "Log out",
  },
  auth: {
    loginTitle: "Log in",
    signupTitle: "Sign up",
    email: "Email",
    password: "Password",
    confirmPassword: "Confirm password",
  },
  chat: {
    inputPlaceholder: "Send a message...",
    helper: "Press Enter to send, Shift+Enter for a new line.",
    defaultTitle: "New conversation",
  },
  settings: {
    sectionTitle: "Settings",
    account: "Account",
    name: "Name",
    yourName: "Your name",
    interfaceLanguage: "Interface language",
    interfaceLanguageDescription:
      "This controls the language of the interface. You can change it at any time.",
    cancel: "Cancel",
    saveChanges: "Save changes",
  },
};

export default common;
export type CommonMessages = typeof common;
