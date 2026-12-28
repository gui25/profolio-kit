import { get, put, head } from '@vercel/blob';
import { handle } from '../server.js';
export default {
  fetch(req) {
    return handle(req, { get, put, head }, process.env);
  },
};
