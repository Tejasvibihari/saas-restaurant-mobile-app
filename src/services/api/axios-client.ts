import axios from 'axios';

const baseURL = process.env.EXPO_PUBLIC_API_URL;

export const axiosClient = axios.create({
  baseURL,
  timeout: 15_000,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
});

axiosClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => Promise.reject(error),
);
