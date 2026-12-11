// Run with Node 22+ against sources/webshims after build_webshims.sh applies
// the pinned patch. Only the positive transport test opens a real socket,
// against a loopback fixture supplied as the optional second argument.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(process.argv[2]??'sources/webshims/src/emsocket/proxy.js','utf8');
const calls=[], context={setTimeout,clearTimeout,Uint8Array,ArrayBuffer,console};
context.self=context;
context.WebSocket=class {
    constructor(url) {
        calls.push(url);
        if (!url) throw Error('Unintended empty WebSocket URL');
        return new WebSocket(url);
    }
};
vm.runInNewContext(source,context);
const tick=()=>new Promise(resolve=>setTimeout(resolve,20));
context.setProxy('','');
const a=new context.ProxyLink(4001,true), b=new context.ProxyLink(4002,true);
await tick();
assert.deepEqual(calls,[],'offline setup and virtual UDP bind must not open a transport');
assert.ok(!a.dead&&!b.dead, 'local sockets remain usable');
a.close();b.close();

// A real attempt to send to a nonlocal address with no endpoint still reports
// failure to the caller rather than treating worker.js as an endpoint.
const t=new context.ProxyLink(4003,false);
const failed=new Promise(resolve=>t.onclose=resolve);
t.connect('192.0.2.10',80);
await failed;
assert.deepEqual(calls,[],'empty transport must never reach the browser WebSocket constructor');
t.close();

const endpoint=process.argv[3];
if (endpoint) {
    assert.match(endpoint,/^ws:\/\/127\.0\.0\.1:\d+\/$/);
    // Advertised peers are reachable even when no home proxy is configured.
    context.setPeers(JSON.stringify([{ws:endpoint,ips:['192.0.2.9']}]));
    const guest=new context.ProxyLink(4122,true);
    const direct=new Promise(resolve=>guest.onmessage=(data,ip,port)=>resolve([Array.from(new Uint8Array(data)),ip,port]));
    guest.sendto(new Uint8Array([13,17]),'192.0.2.9',5199);
    assert.deepEqual(await direct,[[13,17],'192.0.2.9',5199]);
    guest.close();
    context.setPeers('[]');
    context.setProxy(endpoint,'');
    const answer=await context.requestAssignment();
    assert.equal(answer.address,'192.0.2.4');
    const udp=new context.ProxyLink(4123,true);
    await new Promise(resolve=>udp.onopen=resolve);
    const replied=new Promise(resolve=>udp.onmessage=(data,ip,port)=>resolve([Array.from(new Uint8Array(data)),ip,port]));
    udp.sendto(new Uint8Array([2,3,5,7]),'192.0.2.8',9123);
    assert.deepEqual(await replied,[[2,3,5,7],'192.0.2.8',9123]);
    udp.close();
    const tcp=new context.ProxyLink(4124,false);
    const opened=new Promise(resolve=>tcp.onopen=resolve);
    tcp.connect('192.0.2.10',80);
    await opened;
    const echo=new Promise(resolve=>tcp.onmessage=data=>resolve(Array.from(new Uint8Array(data))));
    tcp.send(new Uint8Array([19,23]));
    assert.deepEqual(await echo,[19,23]);
    tcp.close();
    assert.deepEqual(calls,[endpoint,endpoint,endpoint,endpoint],'direct peer, assignment, bound UDP and proxied TCP');
}
console.log('No-proxy source tests passed'+(endpoint?'; configured UDP and TCP loopback round-trips passed':''));
