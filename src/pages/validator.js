import React from 'react';
import useBrokenLinks from '@docusaurus/useBrokenLinks';
import Head from '@docusaurus/Head';
import Validator from '../components/Validator';
import '../components/Validator/style.css';

export default function ValidatorPage() {
  const links = useBrokenLinks();
  for (const id of ['validate', 'consent-digest', 'sdk']) links.collectAnchor(id);
  return <>
    <Head>
      <title>Payload validator | OLIP</title>
      <meta name="description" content="Check fictional OLIP 1.0 handoff JSON and compare consent digests locally. Download the same offline validation engine for JavaScript and TypeScript."/>
      <link rel="canonical" href="https://olip.ai/validator/"/>
    </Head>
    <Validator/>
  </>;
}
