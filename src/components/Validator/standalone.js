import React from 'react';
import {createRoot} from 'react-dom/client';
import Validator from './index';

const root=document.getElementById('root');
const download=root.dataset.download;
const base=download.startsWith('data:')?'https://olip.ai':'';
createRoot(root).render(<Validator download={download} base={base} playground={root.dataset.playground}/>);
