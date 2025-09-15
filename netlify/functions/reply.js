 <script>
    // Config
    const USE_PROXY_PATH = '/.netlify/functions/reply'; // Netlify function endpoint (recommended)

    const generateBtn = document.getElementById('generateBtn');
    const clearBtn = document.getElementById('clearBtn');
    const postInput = document.getElementById('postInput');
    const resultsEl = document.getElementById('results');
    const status = document.getElementById('status');
    const providerSelect = document.getElementById('providerSelect');
    const envChip = document.getElementById('envChip');

    function setStatus(html){ status.innerHTML = html; }

    function showLoader(){ setStatus('<div class="loader" aria-hidden="true"></div>'); }

    function renderReplies(list){
      resultsEl.innerHTML = '';
      resultsEl.style.display = 'grid';
      for(const r of list){
        const card = document.createElement('div'); card.className='reply';
        card.innerHTML = `<div class="label">${r.label}</div><div class="text">${escapeHtml(r.text)}</div>`;
        resultsEl.appendChild(card);
      }
    }

    function escapeHtml(unsafe){ return unsafe.replace(/[&<"'>]/g, function(m){ return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;', "'":"&#039;" }[m]; }); }

    clearBtn.addEventListener('click', ()=>{ postInput.value=''; resultsEl.style.display='none'; setStatus(''); });

    providerSelect.addEventListener('change', ()=>{
      const v = providerSelect.value;
      if(v==='proxy') envChip.textContent = 'Mode: Proxy';
      else if(v==='openai') envChip.textContent = 'Mode: Direct OpenAI (unsafe)';
      else if(v==='huggingface') envChip.textContent = 'Mode: Direct HuggingFace (unsafe)';
    });

    async function fetchRepliesProxy(postText){
      const resp = await fetch(USE_PROXY_PATH, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ text: postText })
      });
      if(!resp.ok){ throw new Error('Proxy error: '+resp.statusText); }
      return resp.json();
    }

    // Direct in-browser usage (NOT recommended for production because keys are exposed)
    async function fetchRepliesOpenAI(postText, apiKey){
      const system = `You are an expert social media engagement assistant. Given a social media post, produce five distinct full replies (one each): Authority, Curiosity, Value, Contrarian, Humor. Return JSON with keys: authority, curiosity, value, contrarian, humor.`;
      const prompt = `Post: "${postText.replace(/"/g,'\"')}"\n\nProduce five concise ready-to-post replies labelled as Authority, Curiosity, Value, Contrarian, Humor. Each should be 1-2 sentences.`;

      const payload = { model: 'gpt-4o-mini', messages: [{role:'system', content:system}, {role:'user', content:prompt}], max_tokens:300, temperature:0.8 };

      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method:'POST', headers:{'Content-Type':'application/json','Authorization':'Bearer '+apiKey}, body: JSON.stringify(payload)
      });
      if(!res.ok) throw new Error('OpenAI error: '+res.statusText);
      const data = await res.json();
      const output = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || '';
      return parseRepliesFromText(output);
    }

    async function fetchRepliesHuggingFace(postText, apiKey){
      // Simple HF text-generation call. Adjust model and input as needed.
      const prompt = `You are an engagement assistant. Post: \"${postText.replace(/"/g,'\\"')}\"\nProduce five ready-to-post replies labelled Authority, Curiosity, Value, Contrarian, Humor.`;
      const res = await fetch('https://api-inference.huggingface.co/models/gpt2', {
        method:'POST', headers:{'Authorization':'Bearer '+apiKey, 'Content-Type':'application/json'},
        body: JSON.stringify({ inputs: prompt, parameters:{ max_new_tokens:200, temperature:0.8 } })
      });
      if(!res.ok) throw new Error('HuggingFace error: '+res.statusText);
      const data = await res.json();
      const text = (Array.isArray(data) && data[0] && (data[0].generated_text || data[0].generated_text)) || (data.generated_text || JSON.stringify(data));
      return parseRepliesFromText(text);
    }

    // Very naive parser that looks for labels. The serverless function will return structured JSON.
    function parseRepliesFromText(text){
      const labels = ['Authority','Curiosity','Value','Contrarian','Humor'];
      const out = [];
      for(const lab of labels){
        const re = new RegExp(lab+"[:\-]\\s*([\s\S]*?)(?=(?:Authority|Curiosity|Value|Contrarian|Humor|$))","i");
        const m = text.match(re);
        out.push({ label: lab+' Reply', text: m ? m[1].trim() : '' });
      }
      return out;
    }

    async function handleGenerate(){
      const text = postInput.value.trim();
      if(!text) return setStatus('<div style="color:#ff6b6b">Please paste a post first.</div>');
      resultsEl.style.display='none';
      setStatus('');
      showLoader();

      try{
        const mode = providerSelect.value;
        let json;
        if(mode==='proxy'){
          json = await fetchRepliesProxy(text);
        } else if(mode==='openai'){
          const key = prompt('Paste your OpenAI API key (it will NOT be saved)');
          json = await fetchRepliesOpenAI(text, key);
        } else if(mode==='huggingface'){
          const key = prompt('Paste your Hugging Face API key (it will NOT be saved)');
          json = await fetchRepliesHuggingFace(text, key);
        }

        // If we received a structured object (proxy should return { authority:..., curiosity:... })
        if(json && typeof json === 'object' && (json.authority || json.curiosity)){
          const list = [
            {label:'Authority Reply', text: json.authority || json[0]},
            {label:'Curiosity Reply', text: json.curiosity || json[1]},
            {label:'Value Reply', text: json.value || json[2]},
            {label:'Contrarian Reply', text: json.contrarian || json[3]},
            {label:'Humor Reply', text: json.humor || json[4]}
          ];
          renderReplies(list);
        } else if(Array.isArray(json)){
          renderReplies(json);
        } else {
          // try to parse raw text
          const parsed = parseRepliesFromText(JSON.stringify(json));
          renderReplies(parsed);
        }

        setStatus('Done');
      }catch(err){
        console.error(err);
        setStatus('<div style="color:#ff6b6b">Error: '+escapeHtml(String(err))+'</div>');
      }
    }

    generateBtn.addEventListener('click', handleGenerate);

  </script>
      
