export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const [{ prisma }, { initBot }] = await Promise.all([
      import('@/lib/database/prisma'),
      import('@/bot'),
    ])
    await prisma.$connect()
    // The website should stay up when Discord is down or the token is wrong.
    await initBot().catch((err) => console.error('The bot failed to start:', err))
  }
}
