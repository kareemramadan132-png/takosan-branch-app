import {cpSync,mkdirSync} from 'fs';
mkdirSync('dist',{recursive:true});cpSync('www','dist',{recursive:true});
console.log('web/PWA build -> dist/');
