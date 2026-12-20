import Head from "next/head";
import { useRouter } from "next/router";
import type { AppProps } from "next/app";
import "../styles/shop.css";

export default function ShopApp({ Component, pageProps }: AppProps) {
  const { pathname } = useRouter();
  const publicPage = pathname === "/" || pathname === "/marketplace";
  return (
    <>
      <Head>
        {!publicPage && <meta name="robots" content="noindex, nofollow" />}
        <link rel="icon" type="image/png" href="/branding/icon-512.png" />
      </Head>
      <Component {...pageProps} />
    </>
  );
}
