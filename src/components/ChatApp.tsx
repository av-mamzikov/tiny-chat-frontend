import React, { useState, useEffect, useRef, useCallback } from 'react';

interface Message {
  id?: string;
  name?: string;
  message: string;
  isMe?: boolean;
  isSystem?: boolean;
}

interface WebSocketMessage {
  id?: string;
  name: string;
  message: string;
}

const ChatApp: React.FC = () => {
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [name, setName] = useState<string>('');
  const [messageInput, setMessageInput] = useState<string>('');
  const [sentMessageIds] = useState<Set<string>>(new Set());
  
  const wsRef = useRef<WebSocket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Fallback UUID generator for non-secure contexts
  const generateUUID = useCallback((): string => {
    if (crypto && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    // Fallback for non-secure contexts
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const addMessage = useCallback((msg: string, senderName?: string, isMe?: boolean, isSystem?: boolean) => {
    const newMessage: Message = {
      message: msg,
      name: senderName,
      isMe: isMe || false,
      isSystem: isSystem || false
    };
    
    setMessages(prev => [...prev, newMessage]);
  }, []);

  const connect = useCallback(() => {
    // Connect to separate backend server
    const backendUrl = import.meta.env.VITE_BACKEND_URL || 'ws://localhost:5000';
    const wsUrl = `${backendUrl}/ws`;
    
    wsRef.current = new WebSocket(wsUrl);

    wsRef.current.onopen = () => {
      setIsConnected(true);
      addMessage('[Connected to chat!]', undefined, false, true);
    };

    wsRef.current.onmessage = (event) => {
      try {
        const msgObj: WebSocketMessage = JSON.parse(event.data);
        if (msgObj && msgObj.name && msgObj.message) {
          // Skip messages we sent ourselves
          if (msgObj.id && sentMessageIds.has(msgObj.id)) {
            return;
          }
          addMessage(msgObj.message, msgObj.name, false);
        } else {
          addMessage(event.data, undefined, false, true);
        }
      } catch {
        addMessage(event.data, undefined, false, true);
      }
    };

    wsRef.current.onclose = () => {
      setIsConnected(false);
      addMessage('[Disconnected from chat]', undefined, false, true);
      // Try to reconnect after 3 seconds
      setTimeout(() => connect(), 3000);
    };

    wsRef.current.onerror = () => {
      addMessage('[WebSocket error]', undefined, false, true);
    };
  }, [addMessage, sentMessageIds]);

  const sendMessage = useCallback(() => {
    const trimmedName = name.trim();
    const trimmedMessage = messageInput.trim();
    
    if (trimmedName && trimmedMessage && isConnected && wsRef.current) {
      const msgId = generateUUID();
      const msgObj: WebSocketMessage = {
        id: msgId,
        name: trimmedName,
        message: trimmedMessage
      };
      
      sentMessageIds.add(msgId);
      wsRef.current.send(JSON.stringify(msgObj));
      addMessage(trimmedMessage, trimmedName, true);
      setMessageInput('');
    }
  }, [name, messageInput, isConnected, generateUUID, sentMessageIds, addMessage]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }, [sendMessage]);

  // Initialize WebSocket connection on component mount
  useEffect(() => {
    connect();
    
    // Cleanup on unmount
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, [connect]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  return (
    <div className="chat-container">
      <h2>Group Chat</h2>
      <div className="messages" id="messages">
        {messages.map((msg, index) => (
          <div 
            key={index} 
            className={`message ${msg.isMe ? 'me' : ''} ${msg.isSystem ? 'system' : ''}`}
          >
            {msg.name ? (
              <>
                <span className="name">{msg.name}</span>: {msg.message}
              </>
            ) : (
              msg.message
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>
      <div className="input-row">
        <input
          type="text"
          placeholder="Type your name..."
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="name-input"
        />
        <input
          type="text"
          placeholder="Type your message..."
          value={messageInput}
          onChange={(e) => setMessageInput(e.target.value)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          className="message-input"
        />
      </div>
    </div>
  );
};

export default ChatApp;
