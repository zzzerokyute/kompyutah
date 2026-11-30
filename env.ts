import { cleanEnv, str, url } from "envalid";

export const env = cleanEnv(process.env, {
  NODE_ENV: str({
    choices: ['development', 'production'],
    default: 'development',
  }),
  NEXT_PUBLIC_APP_URL: url(),
  BETTER_AUTH_URL: url(),
  BETTER_AUTH_SECRET: str(),
});
