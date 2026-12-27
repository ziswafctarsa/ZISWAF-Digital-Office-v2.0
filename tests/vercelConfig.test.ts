import assert from 'node:assert/strict'
import {test} from 'node:test'
import {loadConfigFromFile} from 'vite'

test('Vercel builds require the matching office mode and a publishable Supabase key', async () => {
  const names = ['VERCEL_ENV', 'VITE_APP_MODE', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY']
  const original = names.map(name => [name, process.env[name]] as const)
  const load = () => loadConfigFromFile({command: 'build', mode: 'staging'}, undefined, process.cwd(), 'silent')

  try {
    process.env.VITE_SUPABASE_URL = 'https://testfixture.supabase.co'
    for (const [target, expected] of [['preview', 'staging'], ['production', 'production']]) {
      process.env.VERCEL_ENV = target
      process.env.VITE_APP_MODE = expected === 'production' ? 'staging' : 'production'
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_testfixture'
      await assert.rejects(load, new RegExp('VITE_APP_MODE=' + expected))

      process.env.VITE_APP_MODE = expected
      assert.ok(await load())
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_secret_testfixture'
      await assert.rejects(load, /Konfigurasi Supabase publik/)
    }

    delete process.env.VERCEL_ENV
    assert.ok(await load())
  } finally {
    for (const [name, value] of original) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
  }
})
