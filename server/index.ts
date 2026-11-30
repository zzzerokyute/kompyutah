import { Elysia } from 'elysia'
import { example } from './routes/example/index'

export const app = new Elysia({ prefix: '/api' })
  .use(example)