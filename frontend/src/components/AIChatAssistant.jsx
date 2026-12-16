import React, { useState } from 'react';
import { MessageSquare, Send, Bot, User } from 'lucide-react';

export default function AIChatAssistant() {
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Hello! I am your AI Trading Intelligence Assistant. Ask me anything about Bitcoin market direction, 4H trend, whale activity, 15M setups, or risk rules.'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const sendMessage = (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMsg = input;
    setInput('');
    setMessages(prev => [...prev, { sender: 'user', text: userMsg }]);
    setLoading(true);

    fetch('/api/ai/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: userMsg })
    })
      .then(res => res.json())
      .then(data => {
        setMessages(prev => [...prev, { sender: 'bot', text: data.response }]);
        setLoading(false);
      })
      .catch(err => {
        console.error("Chat error:", err);
        setMessages(prev => [...prev, { sender: 'bot', text: 'Error communicating with AI Assistant.' }]);
        setLoading(false);
      });
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-[#181a20] border border-[#2b313a] rounded-xl p-6 shadow-lg">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-[#f0b90b]" />
          AI Trading Assistant & Research Terminal
        </h2>
        <p className="text-xs text-gray-400 mt-1">Interactive reasoning engine grounded in live Binance market data, multi-timeframe TA, and news feeds.</p>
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
          {loading && (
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
            placeholder="Ask e.g. What is Bitcoin doing right now? Why is BTC moving? What is the 4H trend?"
            className="flex-1 bg-[#0b0e11] border border-[#2b313a] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#f0b90b]"
          />
          <button
            type="submit"
            className="bg-[#f0b90b] text-[#181a20] p-3 rounded-xl hover:bg-[#f0b90b]/90 transition-all font-bold flex items-center justify-center"
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </div>
  );
}
