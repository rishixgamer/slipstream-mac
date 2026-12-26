# Slipstream

**[Will this GGUF fit my Mac?](https://rishixgamer.github.io/slipstream-mac/)**

I'm building Slipstream to run local language models on Apple silicon. The first part you can use today is a browser calculator. Pick a model and change the context length to see how much memory you might have left. The native Mac app is still private.

[Try it in your browser](https://rishixgamer.github.io/slipstream-mac/) · [Watch the 14-second example](https://rishixgamer.github.io/slipstream-mac/#example) · [Report a problem](https://github.com/rishixgamer/slipstream-mac/issues)

[![The same 7B model on an 8 GiB Mac leaves an estimated 77 MiB at 8K tokens and goes 499 MiB over budget at 16K.](media/context.png)](https://rishixgamer.github.io/slipstream-mac/)

## Try it

[Compare all six models](https://rishixgamer.github.io/slipstream-mac/#compare) with the same memory and context. The largest window shown for each is the last slider setting that leaves at least 512 MiB beyond your reserve. This is a rule of thumb for the calculator.

1. Pick your Mac's unified memory and a sample. You can also choose a local GGUF file.
2. Set the context length you plan to use. If you keep other apps open, increase the amount set aside for them.
3. Look at the margin. If it's tight, try a shorter context or a smaller model.
4. Use **Copy link** to share a sample with the same settings. For a local file, **Copy estimate** gives you a text summary without the filename.

Your browser reads up to the first 16 MiB of a selected file to inspect the metadata and tensor directory. It never uploads the file or runs the model. Preset links keep settings in the URL fragment, which the browser omits from its request to the site. This project has no analytics. GitHub Pages serves the site.

## Show me where the estimate falls short

Got a minute? Open the [8 GB example](https://rishixgamer.github.io/slipstream-mac/#fit/q7/8/8192/2), pick your Mac's memory and move the slider one step. [Tell me what you'd do next](https://github.com/rishixgamer/slipstream-mac/issues/1). Would you load it, shorten the context, or switch models?

I'm Rishi Haldar, a CS student at UMass Amherst. I'm looking for five people who ran a local model on Apple silicon in the last month. I'm especially interested in 8 or 16 GB Macs. Where do you get stuck when you pick a model? What would make you switch from your current app?

[Email me about a 15-minute walkthrough](mailto:rishihaldar@umass.edu?subject=Slipstream%20walkthrough) with the tool you usually use. I'll share my screen with a sample model. You don't have to install anything or show me your files. I won't record the call. I'll ask before taking coded notes and delete them within 30 days.

If you prefer to leave feedback on GitHub, please keep personal details, file paths and logs out of public issues. A sample preset, RAM size and context length are enough to reproduce a calculation.

## How the estimate works

The calculator uses binary units. The model and runtime share the memory left after the reserve.

| Component | Calculation |
| --- | --- |
| Weights | File size rounded up to MiB |
| Context | Round tokens up to a multiple of 256. Multiply by layers, KV heads, head dimension and 4 bytes for an FP16 key and value. Round up to MiB. |
| Runtime workspace | 1,024 MiB plus 1 MiB per 64 tokens, rounded up |
| Reserve | The largest of 2 GiB, one eighth of memory and the amount you choose |
| Margin | Unified memory minus all four components |

For example, the 7B sample uses 4,467 MiB for weights. At 8,192 tokens the cache adds 448 MiB and the workspace adds 1,152 MiB. Set aside 2,048 MiB on an 8,192 MiB machine and the estimate leaves just 77 MiB. At 16,384 tokens the cache doubles and the workspace grows by 128 MiB.

These are planning estimates. The calculator can't see live memory pressure or tell you how fast a model will run. Cache precision, backend, batch size and other apps change the result. A model can still fail to load with a positive margin.

### Supported files

The first two presets use the Q4_K_M versions of [Qwen2.5 Coder 1.5B Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/tree/f86cb2c1fa58255f8052cc32aeede1b7482d4361) and [Qwen2.5 Coder 7B Instruct](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/tree/13fb94bfda8c8cf22497dc57b78f391a9acb426a). The files are 1,117,320,768 and 4,683,073,536 bytes respectively. No model download is needed.

Try the same 16 GiB Mac with a 16K context and a 2 GiB reserve. Each link opens a working estimate for that Q4_K_M Instruct file.

| Open preset | GGUF size in bytes | Estimated margin | Source |
| --- | ---: | ---: | --- |
| [Llama 3.2 3B](https://rishixgamer.github.io/slipstream-mac/#fit/l3/16/16384/2) | 2,019,377,696 | 9,338 MiB left | [GGUF metadata](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/blob/5ab33fa94d1d04e903623ae72c95d1696f09f9e8/Llama-3.2-3B-Instruct-Q4_K_M.gguf) |
| [Llama 3.1 8B](https://rishixgamer.github.io/slipstream-mac/#fit/l8/16/16384/2) | 4,920,739,232 | 6,315 MiB left | [GGUF metadata](https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/blob/bf5b95e96dac0462e2a09145ec66cae9a3f12067/Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf) |
| [Qwen2.5 Coder 14B](https://rishixgamer.github.io/slipstream-mac/#fit/q14/16/16384/2) | 8,988,111,072 | 1,412 MiB left | [GGUF metadata](https://huggingface.co/bartowski/Qwen2.5-Coder-14B-Instruct-GGUF/blob/5b379ec4bf71bafecb5f9081ad28b19939128988/Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf) |
| [Qwen2.5 Coder 32B](https://rishixgamer.github.io/slipstream-mac/#fit/q32/16/16384/2) | 19,851,336,672 | 9,972 MiB over | [GGUF metadata](https://huggingface.co/bartowski/Qwen2.5-Coder-32B-Instruct-GGUF/blob/40b525506a4f98ed425882fa6dfc90cc8139065e/Qwen2.5-Coder-32B-Instruct-Q4_K_M.gguf) |

The file reader supports a subset of dense Qwen2 and Llama models in single-file, little-endian GGUF v2 or v3. It expects standard attention with separate Q, K and V tensors and supported tensor types in storage order. It skips split files, mixtures of experts, hybrid layouts, MLX folders and headers too large for the read limit. The context slider stops at the smaller of the declared limit and 131,072 tokens. An accepted header doesn't verify the entire file or guarantee backend support.

## Run locally

The site has no build step. With Python 3 installed, run the following command from the repository and open [localhost](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the tests with a recent Node.js version.

```sh
node --test
```

For a new model layout, please include a small synthetic test fixture and the calculation you expect. Keep weights and private data out of the repo.

[MIT license](LICENSE)
