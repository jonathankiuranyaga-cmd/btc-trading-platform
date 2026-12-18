import React, { useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { MessageSquare, Send, Bot, User } from 'lucide-react';
import { apiRequest } from '../api';

const welcomeMessage = {
  sender: 'bot',
  text: 'Hello! I am your AI Trading Intelligence Assistant. Ask about market direction, timeframe trends, setups, or risk rules.'
};

function readConversations() {
  try {
    return JSON.parse(window.localStorage.getItem('aiChatConversations') || '{}');
  } catch (error) {
    console.warn('Could not restore saved AI chat history:', error);
    return {};
  }
}

export default function AIChatAssistant({ symbol }) {
  const [conversations, setConversations] = useState(readConversations);
  const [input, setInput] = useState('');
  const messages = conversations[symbol] || [welcomeMessage];
  const chatMutation = useMutation({
    mutationFn: ({ message, pair }) => apiRequest('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, symbol: pair })
    }),
    onSuccess: (data, variables) => {
      setConversations(previous => ({
        ...previous,
        [variables.pair]: [...(previous[variables.pair] || [welcomeMessage]), { sender: 'bot', text: data.response }]
      }));
    },
    onError: (error, variables) => {
      setConversations(previous => ({
        ...previous,
        [variables.pair]: [
          ...(previous[variables.pair] || [welcomeMessage]),
          { sender: 'bot', text: `Could not get an assistant response: ${error.message}` }
        ]
      }));
    }
  });

  useEffect(() => {
    window.localStorage.setItem('aiChatConversations', JSON.stringify(conversations));
  }, [conversations]);

  const sendMessage = (e) => {
    e.preventDefault();
    if (!input.trim() || chatMutation.isPending) return;

    const userMsg = input;
    setInput('');
    setConversations(previous => ({
      ...previous,
      [symbol]: [...(previous[symbol] || [welcomeMessage]), { sender: 'user', text: userMsg }]
    }));
    chatMutation.mutate({ message: userMsg, pair: symbol });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#181a20] border border-[#2b313a] rounded-xl p-6 shadow-lg">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#f0b90b]" />
          AI Trading Assistant & Research Terminal
        </h2>
        <p className="text-xs text-gray-400 mt-1">
          {symbol} analysis grounded in live market data, multi-timeframe analysis, and available news context. OpenAI is used when configured; otherwise replies use a local rule-based fallback.
        </p>
      </div>

      <div className="bg-[#181a20] border border-[#2b313a] rounded-xl shadow-lg flex flex-col h-[550px]">
        {/* Messages Container */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {messages.map((m, idx) => {
            const isBot = m.sender === 'bot';
            return (
              <div key={idx} className={`flex items-start space-x-3 ${isBot ? '' : 'flex-row-reverse space-x-reverse'}`}>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${isBot ? 'bg-[#f0b90b] text-[#181a20]' : 'bg-[#2b313a] text-white'}`}>
                  {isBot ? <Bot className="w-5 h-5" /> : <User className="w-5 h-5" />}
                </div>
                <div className={`max-w-xl p-4 rounded-xl text-sm leading-relaxed ${isBot ? 'bg-[#0b0e11] border border-[#2b313a] text-gray-200' : 'bg-[#f0b90b] text-[#181a20] font-medium'}`}>
                  {m.text}
                </div>
              </div>
            );
          })}
          {chatMutation.isPending && (
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 rounded-lg bg-[#f0b90b] text-[#181a20] flex items-center justify-center animate-pulse">
                <Bot className="w-5 h-5" />
              </div>
              <div className="bg-[#0b0e11] border border-[#2b313a] p-4 rounded-xl text-sm text-gray-400">
                Analyzing live market conditions & multi-timeframe structures...
              </div>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form onSubmit={sendMessage} className="p-4 border-t border-[#2b313a] bg-[#181a20] flex items-center space-x-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={`Ask about ${symbol}, its trend, setup, or risk levels`}
            className="flex-1 bg-[#0b0e11] border border-[#2b313a] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#f0b90b]"
          />
          <button
            type="submit"
            disabled={chatMutation.isPending || !input.trim()}
            className="bg-[#f0b90b] text-[#181a20] p-3 rounded-xl hover:bg-[#f0b90b]/90 transition-all font-bold flex items-center justify-center"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
