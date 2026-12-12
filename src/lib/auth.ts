import { betterAuth } from 'better-auth'
import { prismaAdapter } from 'better-auth/adapters/prisma'
import { genericOAuth } from 'better-auth/plugins'
import { nextCookies } from 'better-auth/next-js'
import { prisma } from './prisma'
import { accountUrl, siteUrl } from './urls'

const BASE_URL = siteUrl()
const ACCOUNT_URL = accountUrl()

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: 'postgresql' }),
  baseURL: BASE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  account: {
    storeStateStrategy: 'cookie',
  },
  user: {
    additionalFields: {
      username: {
        type: 'string',
        required: false,
        input: false,
      },
      permissionLevel: {
        type: 'number',
        required: false,
        input: false,
        defaultValue: 0,
      },
    },
  },
  plugins: [
    genericOAuth({
      config: [
        {
          providerId: 'tutla',
          clientId: process.env.TUTLA_CLIENT_ID!,
          clientSecret: process.env.TUTLA_CLIENT_SECRET!,
          authorizationUrl: `${ACCOUNT_URL}/api/oauth/authorize`,
          tokenUrl: `${ACCOUNT_URL}/api/oauth/token`,
          userInfoUrl: `${ACCOUNT_URL}/api/oauth/userinfo`,
          scopes: ['all'],
          redirectURI: `${BASE_URL}/login/callback`,
          // Keep the name, email and picture in step with the Tutla account on every sign-in.
          overrideUserInfo: true,
          getUserInfo: async (tokens) => {
            const res = await fetch(`${ACCOUNT_URL}/api/oauth/userinfo`, {
              headers: { Authorization: `Bearer ${tokens.accessToken}` },
            })
            if (!res.ok) return null
            const user = await res.json()

            return {
              id: user.id,
              name: user.name,
              email: user.email,
              image: user.avatarUrl,
              emailVerified: user.emailVerified ?? false,
              username: user.username,
              permissionLevel: user.permissionLevel,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
            } as any
          },
        },
      ],
    }),
    // Has to be last, so it sees the cookies the other plugins set.
    nextCookies(),
  ],
})

export type Session = typeof auth.$Infer.Session
export type User = Session['user'] & { username?: string; permissionLevel?: number }
