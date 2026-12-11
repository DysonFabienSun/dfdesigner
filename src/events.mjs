export function createEvents(version, disconnect) {
  const clients = new Map();
  return {
    get connected() { return clients.size > 0; },
    connect(response, previousVersion, initialShow) {
      const current = !previousVersion || previousVersion === version;
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      // A reconnect sends the last event ID. A fresh page has no event ID.
      response.write(`retry: 500\nid: ${version}\n`);
      response.write(message('hello', { version }));
      if (current && initialShow) response.write(message('show', initialShow));
      clients.set(response, current);
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
      response.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(response);
        if (!clients.size) disconnect();
      });
      return current;
    },
    send(event, data) {
      const body = message(event, data);
      let delivered = false;
      for (const [client, current] of clients) {
        if (!current) continue;
        client.write(body);
        delivered = true;
      }
      return delivered;
    },
    close() {
      for (const client of clients.keys()) client.end();
    },
  };
}

function message(event, data) {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}
