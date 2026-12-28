import { get, put } from '@vercel/blob';
import { handle } from '../server.js';
export default {
  fetch(req) {
    return handle(req, { get, put }, process.env);
  },
};
