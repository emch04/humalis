// La même route JSON avec net/http, la bibliothèque standard de Go. Usage : PORT=3104 ./serveur
package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
)

type message struct {
	ID    string `json:"id"`
	Texte string `json:"texte"`
}

func main() {
	messages := []message{{ID: "1", Texte: "Bonjour"}}
	port := os.Getenv("PORT")
	if port == "" {
		port = "3104"
	}
	http.HandleFunc("GET /api/messages", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		json.NewEncoder(w).Encode(messages)
	})
	fmt.Println("prêt : " + port)
	http.ListenAndServe("127.0.0.1:"+port, nil)
}
