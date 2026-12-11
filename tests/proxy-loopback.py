"""Exercise the actual WebSocket transport on localhost, never on a public proxy.
Requires Python websockets and Node 22+. Use a patched webshims checkout.
"""
import asyncio
from pathlib import Path
import sys
from websockets.asyncio.server import serve

async def main():
    commands=[]
    async def handler(socket):
        async for message in socket:
            if isinstance(message,bytes):
                await socket.send(message);continue
            commands.append(message)
            if message=='NEWADDR': response='ADDR 192.0.2.4 fixture-pass fixture-code'
            elif message=='DIAL 5199': response='DIAL OK'
            elif message=='BIND fixture-pass UDP 4123': response='BIND OK'
            elif message=='PROXY IPV4 TCP 192.0.2.10 80': response='PROXY OK'
            else: raise ValueError(f'unexpected fixture command: {message}')
            await socket.send(response)
    async with serve(handler,'127.0.0.1',0) as server:
        port=server.sockets[0].getsockname()[1]
        proc=await asyncio.create_subprocess_exec('node',str(Path(__file__).with_name('proxy-modes.mjs')),sys.argv[1],f'ws://127.0.0.1:{port}/')
        try: status=await asyncio.wait_for(proc.wait(),10)
        except asyncio.TimeoutError: proc.kill();await proc.wait();raise
        assert status==0
        assert len(commands)==4
asyncio.run(main())
