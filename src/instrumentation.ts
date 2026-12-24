export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { prisma } = await import('@/lib/database/prisma')
    await prisma.$connect()
    // `npm run dev:demo`: made-up data, and no bot.
    if (process.env.TUTLA_DEMO === '1' && process.env.NODE_ENV !== 'production') {
      const { startDemo } = await import('@/lib/demo/start')
      await startDemo()
      return
    }
    const { initBot } = await import('@/bot')
    // The website should stay up when Discord is down or the token is wrong.
    await initBot().catch((err) => console.error('The bot failed to start:', err))
  }
}
