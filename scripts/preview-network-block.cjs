'use strict';
const dns=require('node:dns'),http=require('node:http'),https=require('node:https');
function forbidden(input){const x=String(input?.href??input?.hostname??input?.host??input??'').toLowerCase();return ['api.openai.com','astrologyapi.com','graph.facebook.com','graph.instagram.com'].some(name=>x.includes(name))}
const oldLookup=dns.lookup;dns.lookup=function(host,...args){if(forbidden(host))throw Error('External provider blocked during preview build');return oldLookup.call(this,host,...args)};
if(dns.promises?.lookup){const old=dns.promises.lookup;dns.promises.lookup=function(host,...args){if(forbidden(host))return Promise.reject(Error('External provider blocked during preview build'));return old.call(this,host,...args)}}
for(const mod of [http,https])for(const key of ['request','get']){const old=mod[key];mod[key]=function(input,...args){if(forbidden(input))throw Error('External provider blocked during preview build');return old.call(this,input,...args)}}
if(globalThis.fetch){const old=globalThis.fetch;globalThis.fetch=function(input,...args){if(forbidden(input?.url??input))throw Error('External provider blocked during preview build');return old.call(this,input,...args)}}
