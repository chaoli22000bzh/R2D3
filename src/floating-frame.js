// Execute in the iframe parent's realm so postMessage has the correct source.
window.postToHostedFrame=(frame,data,origin)=>{
 if(frame.ownerDocument===document&&frame.isConnected&&origin===location.origin)
  frame.contentWindow.postMessage(data,origin);
};
