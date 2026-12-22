/* The only file here that is not part of Tribit Connect. It tells the portfolio page which EQ the
   simulated speaker is playing, and shows the page's music on the app's own spectrum display. */
(() => {
  const mock = window.MockBackend;
  if (!mock || window.parent === window) return;
  let emit = () => {};
  const tell = (preset, bands) => {
    const factory = Model.FACTORY.find((p) => p.id === preset);
    parent.postMessage({ from: 'tribit', bands: factory ? Model.bandsOf(factory) : bands }, '*');
  };
  const { connect, receive } = mock;
  mock.connect = (listener) => {
    emit = listener;
    connect((message) => {
      if (message.type === 'state') tell(message.speaker.preset, message.speaker.bands);
      listener(message);
    });
  };
  mock.receive = (message) => {
    if (message.type === 'apply') tell(message.preset, message.bands);
    receive(message);
  };
  addEventListener('message', (event) => {
    if (event.source !== parent || event.data?.type !== 'spectrum') return;
    emit({ type: 'spectrum', listening: true, playing: Boolean(event.data.playing), bands: event.data.bands || [] });
  });
})();
