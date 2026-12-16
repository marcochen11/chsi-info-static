const root = new URL("./", location.href);
root.search = location.search;
root.hash = location.hash;
location.replace(root);
