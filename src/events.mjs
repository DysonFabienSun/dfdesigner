export function createEvents(version, disconnect) {
  const clients = new Map();
  return {
    get viewerConnected() { return [...clients.values()].some(client => client.viewer); },
    connect(response, previousVersion, { viewer = false } = {}) {
      const current = !previousVersion || previousVersion === version;
      response.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-store',
        Connection: 'keep-alive',
      });
      // A reconnect sends the last event ID. A fresh page has no event ID.
      response.write(`retry: 500\nid: ${version}\n`);
      response.write(message('hello', { version }));
      clients.set(response, { current, viewer });
      const heartbeat = setInterval(() => response.write(': heartbeat\n\n'), 15000);
      response.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(response);
        disconnect(clients.size === 0);
      });
      return current;
    },
    send(event, data, { viewerOnly = false } = {}) {
      const body = message(event, data);
      let delivered = false;
      for (const [client, { current, viewer }] of clients) {
        if (!current || (viewerOnly && !viewer)) continue;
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
