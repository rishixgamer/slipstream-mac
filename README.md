# Slipstream

[Open the memory planner](https://rishixgamer.github.io/slipstream-mac/) · [Compare six models](https://rishixgamer.github.io/slipstream-mac/#compare)

Slipstream estimates how much unified memory a GGUF model will use on an Apple silicon Mac. Choose a preset before downloading weights, or open a local file to use its actual size and attention settings. The calculation runs in your browser. The native Mac app is still private.

## What changes when you double the context?

On an 8 GiB Mac with 2 GiB set aside for macOS and apps, Qwen2.5 Coder 7B leaves just 77 MiB at 8K. At 16K, the cache and workspace need another 576 MiB.

| Estimated memory | [8,192 tokens](https://rishixgamer.github.io/slipstream-mac/#fit/q7/8/8192/2) | [16,384 tokens](https://rishixgamer.github.io/slipstream-mac/#fit/q7/8/16384/2) |
| --- | ---: | ---: |
| Model weights | 4,467 MiB | 4,467 MiB |
| KV cache | 448 MiB | 896 MiB |
| Runtime workspace | 1,152 MiB | 1,280 MiB |
| macOS and apps | 2,048 MiB | 2,048 MiB |
| Total | 8,115 MiB | 8,691 MiB |
| **Margin** | **77 MiB left** | **499 MiB over** |

Select a column in the graph to change the context. The dashed line marks your Mac’s memory limit. If space is tight, the planner suggests a shorter context when that would leave at least 512 MiB free. That buffer is a rule of thumb. Actual memory use depends on the runtime, cache precision, batch size and what else is running.

[Watch the 14-second comparison](https://rishixgamer.github.io/slipstream-mac/#example)

## How the estimate works

All sizes use binary units. The calculator rounds each component up to a whole MiB.

| Component | Calculation |
| --- | --- |
| Weights | GGUF file size |
| KV cache | Round the token count up to a multiple of 256. Multiply by the layer count, KV heads per layer, head dimension and 4 bytes for one FP16 key and value pair. |
| Workspace | 1,024 MiB plus 1 MiB per 64 tokens |
| Reserve | The largest of 2 GiB, one eighth of unified memory and the amount you select |
| Margin | Unified memory minus the four components above |

The planner can’t read live memory pressure, predict speed or guarantee a model will load. [Calculation code](fit.mjs) · [Test cases](fit.test.mjs)

## Presets

Each link opens the same 16 GiB Mac with a 16K context and a 2 GiB reserve. The sources identify the exact Q4_K_M Instruct files.

| Model | File size in bytes | Estimated margin | Source |
| --- | ---: | ---: | --- |
| [Qwen2.5 Coder 1.5B](https://rishixgamer.github.io/slipstream-mac/#fit/q15/16/16384/2) | 1,117,320,768 | 11,542 MiB left | [GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/tree/f86cb2c1fa58255f8052cc32aeede1b7482d4361) |
| [Llama 3.2 3B](https://rishixgamer.github.io/slipstream-mac/#fit/l3/16/16384/2) | 2,019,377,696 | 9,338 MiB left | [GGUF](https://huggingface.co/bartowski/Llama-3.2-3B-Instruct-GGUF/blob/5ab33fa94d1d04e903623ae72c95d1696f09f9e8/Llama-3.2-3B-Instruct-Q4_K_M.gguf) |
| [Qwen2.5 Coder 7B](https://rishixgamer.github.io/slipstream-mac/#fit/q7/16/16384/2) | 4,683,073,536 | 7,693 MiB left | [GGUF](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/tree/13fb94bfda8c8cf22497dc57b78f391a9acb426a) |
| [Llama 3.1 8B](https://rishixgamer.github.io/slipstream-mac/#fit/l8/16/16384/2) | 4,920,739,232 | 6,315 MiB left | [GGUF](https://huggingface.co/bartowski/Meta-Llama-3.1-8B-Instruct-GGUF/blob/bf5b95e96dac0462e2a09145ec66cae9a3f12067/Meta-Llama-3.1-8B-Instruct-Q4_K_M.gguf) |
| [Qwen2.5 Coder 14B](https://rishixgamer.github.io/slipstream-mac/#fit/q14/16/16384/2) | 8,988,111,072 | 1,412 MiB left | [GGUF](https://huggingface.co/bartowski/Qwen2.5-Coder-14B-Instruct-GGUF/blob/5b379ec4bf71bafecb5f9081ad28b19939128988/Qwen2.5-Coder-14B-Instruct-Q4_K_M.gguf) |
| [Qwen2.5 Coder 32B](https://rishixgamer.github.io/slipstream-mac/#fit/q32/16/16384/2) | 19,851,336,672 | 9,972 MiB over | [GGUF](https://huggingface.co/bartowski/Qwen2.5-Coder-32B-Instruct-GGUF/blob/40b525506a4f98ed425882fa6dfc90cc8139065e/Qwen2.5-Coder-32B-Instruct-Q4_K_M.gguf) |

## Local files and privacy

The browser reads up to the first 16 MiB of a file to inspect the header and tensor directory. It never uploads the file or runs inference. GitHub Pages hosts the calculator. The site has no analytics.

- **Copy link** saves a preset and its settings in the URL fragment, which stays out of the request to the server. This option is unavailable for local files.
- **Copy estimate** includes the model family and numbers without your filename.

The reader accepts a subset of single-file, little-endian GGUF v2 and v3 files for dense Qwen2 and Llama models. It expects standard attention with separate Q, K and V tensors and supported tensor types in storage order. It skips split files, mixtures of experts, hybrid layouts, MLX folders and headers larger than the read limit. The slider stops at the model’s declared limit or 131,072 tokens, whichever comes first.

## Run locally

From the repository root, start a static server with Python 3 and open [localhost](http://127.0.0.1:8000/).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Run the tests with a recent version of Node.js.

```sh
node --test
```

## Feedback

If an estimate differs from what you observed, [report it on GitHub](https://github.com/rishixgamer/slipstream-mac/issues/1) or [email me](mailto:rishihaldar@umass.edu?subject=Slipstream%20feedback). A preset link and your runtime settings are enough. Keep files, paths and logs private.

I’m also looking for Mac users to [walk through a sample with me](https://rishixgamer.github.io/slipstream-mac/#walkthrough). It takes 15 minutes on my screen.

For a new model layout, include a small synthetic fixture and the result you expect. Keep weights and private data out of the repository.

[MIT license](LICENSE)
